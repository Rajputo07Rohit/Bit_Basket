import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Config } from "./context";
import type { Collections } from "./db";
import { HttpError } from "./http";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 30_000;

/** Create (or replace) a login code for `key` and deliver it. */
export async function issueOtp(c: Collections, config: Config, kind: "staff" | "student", email: string) {
  const _id = `${kind}:${email}`;
  const existing = await c.otps.findOne({ _id });
  // Anyone can ask for a code, so limit how often one email can get one.
  if (existing && Date.now() - existing.createdAt.getTime() < RESEND_AFTER_MS) {
    throw new HttpError(429, "Please wait 30 seconds before asking for another code");
  }
  const code = config.otpDevCode ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  await c.otps.replaceOne(
    { _id },
    { codeHash: await bcrypt.hash(code, 8), createdAt: now, expiresAt: new Date(now.getTime() + TTL_MS), attempts: 0 },
    { upsert: true },
  );
  if (!config.sendOtp) {
    console.log(`[otp] ${kind} login code for ${email}: ${code}`);
    return;
  }
  try {
    await config.sendOtp(email, code);
  } catch (e) {
    // Don't leave a code nobody received (it would also block a resend for 30 s).
    await c.otps.deleteOne({ _id });
    console.error(`[otp] couldn't email ${email}:`, (e as Error).message);
    throw new HttpError(502, "Couldn't send the email right now. Please try again in a minute.");
  }
}

/** Check a code; it works once. Throws a 401/429 with a readable message otherwise. */
export async function consumeOtp(c: Collections, kind: "staff" | "student", email: string, otp: string) {
  const _id = `${kind}:${email}`;
  const rec = await c.otps.findOne({ _id });
  if (!rec || rec.expiresAt < new Date()) throw new HttpError(401, "Code expired, please ask for a new one");
  if (rec.attempts >= MAX_ATTEMPTS) throw new HttpError(429, "Too many wrong codes, please ask for a new one");
  if (!(await bcrypt.compare(otp, rec.codeHash))) {
    await c.otps.updateOne({ _id }, { $inc: { attempts: 1 } });
    throw new HttpError(401, "Wrong OTP");
  }
  await c.otps.deleteOne({ _id });
}
