import { Router } from "express";
import { z } from "zod";
import type { User } from "@bit/shared/types";
import { HOSTELS } from "@bit/shared/constants";
import { requireStudent } from "../auth";
import type { Ctx } from "../context";
import { out } from "../db";
import { parse } from "../http";

/**
 * Same rules as the customer app's profile form. The phone number is the login (checked by SMS),
 * so it can't be changed here, and neither can the COD block or id.
 */
const profilePatch = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  rollNo: z.string().trim().min(4, "Enter your roll number").max(40),
  hostel: z.enum(HOSTELS, { message: "Choose your hostel" }),
  room: z.string().trim().regex(/^[A-Za-z]?\d{1,4}[A-Za-z]?$/, "Enter a room number like 204"),
}).partial();

export function meRoutes({ c }: Ctx) {
  const r = Router();

  r.get("/me", requireStudent, (req, res) => { res.json(req.student); });

  r.patch("/me", requireStudent, async (req, res) => {
    // Unknown fields (phone, codBlocked…) are dropped by zod, never written.
    const patch = parse(profilePatch, req.body);
    const after = await c.users.findOneAndUpdate({ _id: req.student!.id }, { $set: patch }, { returnDocument: "after" });
    res.json(out(after!) as User);
  });

  return r;
}
