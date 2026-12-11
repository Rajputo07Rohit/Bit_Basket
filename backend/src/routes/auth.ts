import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { User } from "@bit/shared/types";
import { requireRole, ROLES, signStaffToken, signStudentToken, toStaff } from "../auth";
import { audit, type Ctx } from "../context";
import { newId, out } from "../db";
import { HttpError, parse } from "../http";
import { consumeOtp, issueOtp } from "../otp";
import { newPasswordFields, passwordRule, phoneRule } from "../passwords";

const email = z.string().trim().toLowerCase().email("Enter a valid email");
const otp = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
/** Compared against when the email is unknown, so a wrong email takes as long as a wrong password. */
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export function authRoutes({ c, config }: Ctx) {
  const r = Router();

  // ── Staff: email and password. A super admin sets the password on the Staff page.
  r.post("/staff/login", async (req, res) => {
    const { email: e, password } = parse(z.object({ email, password: z.string().min(1, "Enter your password") }), req.body);
    const wrong = new HttpError(401, "Wrong email or password");
    const s = await c.staff.findOne({ email: e });
    if (!s || !s.isActive || !s.passwordHash) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw wrong;
    }
    if (s.lockedUntil && s.lockedUntil > new Date()) {
      const mins = Math.ceil((s.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new HttpError(429, `Too many wrong passwords. Try again in ${mins} minute${mins > 1 ? "s" : ""}.`);
    }
    if (!(await bcrypt.compare(password, s.passwordHash))) {
      const fails = (s.loginFails ?? 0) + 1;
      await c.staff.updateOne({ _id: s._id }, fails >= MAX_FAILS
        ? { $set: { loginFails: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } }
        : { $set: { loginFails: fails } });
      throw wrong;
    }
    if (s.loginFails || s.lockedUntil) await c.staff.updateOne({ _id: s._id }, { $unset: { loginFails: "", lockedUntil: "" } });
    res.json({ staff: toStaff(s), token: signStaffToken(s._id, config.jwtSecret) });
  });

  /** A logged-in staff member changes their own password. Other sessions are logged out. */
  r.post("/staff/password", requireRole(ROLES.ALL), async (req, res) => {
    const { current, next } = parse(z.object({ current: z.string(), next: passwordRule }), req.body);
    const s = await c.staff.findOne({ _id: req.staff!.id });
    if (!s?.passwordHash || !(await bcrypt.compare(current, s.passwordHash))) throw new HttpError(400, "Current password is wrong");
    await c.staff.updateOne({ _id: s._id }, { $set: await newPasswordFields(next) });
    await audit(c, req.staff, "staff.password", s.email);
    // A fresh token (issued after the change), so this session carries on.
    res.json({ token: signStaffToken(s._id, config.jwtSecret) });
  });

  // ── Students: mobile number, then a 6-digit code by SMS. First login creates a blank profile.
  r.post("/student/send-otp", async (req, res) => {
    const { phone } = parse(z.object({ phone: phoneRule }), req.body);
    await issueOtp(c, config, phone);
    res.status(204).end();
  });

  r.post("/student/verify", async (req, res) => {
    const { phone, otp: code } = parse(z.object({ phone: phoneRule, otp }), req.body);
    await consumeOtp(c, config, phone, code);
    // Older accounts (from email login) are matched by the phone on their profile.
    let doc = await c.users.findOne({ phone }, { sort: { _id: 1 } });
    if (!doc) {
      const fresh = { _id: newId("u"), name: "", rollNo: "", hostel: "", room: "", phone };
      await c.users.insertOne(fresh);
      doc = fresh;
    }
    const user = out(doc) as User;
    res.json({ user, token: signStudentToken(user.id, config.jwtSecret) });
  });

  return r;
}
