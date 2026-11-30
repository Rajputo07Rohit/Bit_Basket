import { Router } from "express";
import { z } from "zod";
import type { Staff, User } from "@bit/shared/types";
import { signStaffToken, signStudentToken } from "../auth";
import type { Ctx } from "../context";
import { newId, out } from "../db";
import { HttpError, parse } from "../http";
import { consumeOtp, issueOtp } from "../otp";

const email = z.string().trim().toLowerCase().email("Enter a valid email");
const otp = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");
const verifyBody = z.object({ email, otp });

export function authRoutes({ c, config }: Ctx) {
  const r = Router();

  /** When STUDENT_EMAIL_DOMAIN is set, only those emails can log in as students. */
  const checkStudentEmail = (e: string) => {
    const domain = config.studentEmailDomain;
    if (domain && !e.endsWith(domain)) throw new HttpError(400, `Use your ${domain} email, or your staff email`);
  };

  /**
   * The shared login page asks this first: staff go to the admin login (emailed code),
   * students to the shop's code login. Active staff accounts take priority, so staff with a
   * college email still land in the admin app.
   */
  r.post("/identify", async (req, res) => {
    const { email: e } = parse(z.object({ email }), req.body);
    if (await c.staff.countDocuments({ email: e, isActive: true }, { limit: 1 })) return res.json({ kind: "staff" });
    checkStudentEmail(e);
    res.json({ kind: "student" });
  });

  // ── Staff: email, then a code sent to that email. Super admins add staff emails on the Staff page.
  r.post("/staff/send-otp", async (req, res) => {
    const { email: e } = parse(z.object({ email }), req.body);
    if (!(await c.staff.countDocuments({ email: e, isActive: true }, { limit: 1 }))) {
      throw new HttpError(401, "No active staff account uses this email. Ask a super admin to add you.");
    }
    await issueOtp(c, config, "staff", e);
    res.status(204).end();
  });

  r.post("/staff/verify", async (req, res) => {
    const { email: e, otp: code } = parse(verifyBody, req.body);
    await consumeOtp(c, "staff", e, code);
    const s = await c.staff.findOne({ email: e, isActive: true });
    if (!s) throw new HttpError(401, "This staff account is no longer active");
    const { _id, ...rest } = s;
    const staff: Staff = { id: _id, ...rest };
    res.json({ staff, token: signStaffToken(_id, config.jwtSecret) });
  });

  // ── Students: college email, then an OTP. First login creates a blank profile.
  r.post("/student/send-otp", async (req, res) => {
    const { email: e } = parse(z.object({ email }), req.body);
    checkStudentEmail(e);
    await issueOtp(c, config, "student", e);
    res.status(204).end();
  });

  r.post("/student/verify", async (req, res) => {
    const { email: e, otp: code } = parse(z.object({ email, otp }), req.body);
    checkStudentEmail(e);
    await consumeOtp(c, "student", e, code);
    let doc = await c.users.findOne({ email: e });
    if (!doc) {
      const fresh = { _id: newId("u"), email: e, name: "", rollNo: "", hostel: "", room: "", phone: "" };
      // Upsert guards against two verify calls racing for a brand-new student.
      await c.users.updateOne({ email: e }, { $setOnInsert: fresh }, { upsert: true });
      doc = await c.users.findOne({ email: e });
    }
    const user = out(doc!) as User;
    res.json({ user, token: signStudentToken(user.id, config.jwtSecret) });
  });

  return r;
}
