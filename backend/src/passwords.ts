import bcrypt from "bcryptjs";
import { z } from "zod";

/** bcrypt only reads the first 72 bytes, so longer passwords are refused rather than cut short. */
export const passwordRule = z.string()
  .min(8, "Password must be at least 8 characters")
  .refine(p => Buffer.byteLength(p) <= 72, "Password is too long (72 characters at most)");

export const hashPassword = (p: string) => bcrypt.hash(p, 10);

/** Fields that set a new password and log out the account's other sessions. */
export const newPasswordFields = async (p: string) => ({
  passwordHash: await hashPassword(p),
  passwordChangedAt: new Date(),
});

/** Indian mobile number: 10 digits starting 6–9. Accepts spaces, dashes and a +91 or 0 in front. */
export const phoneRule = z.string()
  .transform(s => s.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"));
