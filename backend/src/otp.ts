import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Config } from "./context";
import type { Collections } from "./db";
import { HttpError } from "./http";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 30_000;
/** Every SMS costs money, so one number gets at most this many codes an hour. */
export const MAX_SENDS_PER_HOUR = 5;

/** Create (or replace) a student's login code and text it to their phone. */
export async function issueOtp(c: Collections, config: Config, phone: string) {
  const _id = `student:${phone}`;
  const existing = await c.otps.findOne({ _id });
  // Anyone can ask for a code, so limit how often one number can get one.
  if (existing && Date.now() - existing.createdAt.getTime() < RESEND_AFTER_MS) {
    throw new HttpError(429, "Please wait 30 seconds before asking for another code");
  }
  const now = new Date();
  const limit = await c.otpLimits.findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 60 * 60_000) } },
    { upsert: true, returnDocument: "after" },
  );
  if (limit && limit.count > MAX_SENDS_PER_HOUR) {
    throw new HttpError(429, "Too many codes for this number. Please try again in an hour.");
  }

  const code = config.otpDevCode ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
  await c.otps.replaceOne(
    { _id },
    { codeHash: await bcrypt.hash(code, 8), createdAt: now, expiresAt: new Date(now.getTime() + TTL_MS), attempts: 0 },
    { upsert: true },
  );
  if (!config.sendOtp) {
    console.log(`[otp] login code for ${phone}: ${code}`);
    return;
  }
  try {
    await config.sendOtp(phone, code);
  } catch (e) {
    // Don't leave a code nobody received (it would also block a resend for 30 s).
    await c.otps.deleteOne({ _id });
    await c.otpLimits.updateOne({ _id }, { $inc: { count: -1 } });
    console.error(`[otp] couldn't text ${phone}:`, (e as Error).message);
    throw new HttpError(502, "Couldn't send the SMS right now. Please try again in a minute.");
  }
}

/** Check a code; it works once. Throws a 401/429 with a readable message otherwise. */
export async function consumeOtp(c: Collections, phone: string, otp: string) {
  const _id = `student:${phone}`;
  const rec = await c.otps.findOne({ _id });
  if (!rec || rec.expiresAt < new Date()) throw new HttpError(401, "Code expired, please ask for a new one");
  if (rec.attempts >= MAX_ATTEMPTS) throw new HttpError(429, "Too many wrong codes, please ask for a new one");
  if (!(await bcrypt.compare(otp, rec.codeHash))) {
    await c.otps.updateOne({ _id }, { $inc: { attempts: 1 } });
    throw new HttpError(401, "Wrong OTP");
  }
  // Delete only if still there, so two verify calls racing with the same code can't both pass.
  const { deletedCount } = await c.otps.deleteOne({ _id, codeHash: rec.codeHash });
  if (!deletedCount) throw new HttpError(401, "Code expired, please ask for a new one");
}
