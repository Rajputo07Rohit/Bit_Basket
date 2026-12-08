import type { Staff } from "@bit/shared/types";
import type { Collections } from "./db";
import { newId } from "./db";
import { nowIso } from "./http";

export interface Config {
  jwtSecret: string;
  /** Fixed OTP while no email service is wired up. Unset → random codes. */
  otpDevCode?: string;
  /** Where to send a staff OTP. Defaults to printing it in the server log. */
  sendOtp?: (email: string, code: string) => Promise<void> | void;
  /**
   * Only emails ending with this (e.g. "@bitmesra.ac.in") can log in as students.
   * Unset = any email can log in as a student.
   */
  studentEmailDomain?: string;
  /** "simulated" = fake gateway that always approves; "off" = online payment unavailable. */
  payments?: "simulated" | "off";
  /** Pause before the simulated gateway answers (tests set 0). */
  paymentDelayMs?: number;
  /** Database size limit in MB (512 on the free MongoDB plan). Print uploads pause near it. */
  storageLimitMb?: number;
}

export interface Ctx { c: Collections; config: Config }

const AUDIT_KEEP = 5000;

/** Append to the audit log as the given staff member. */
export async function audit(c: Collections, who: Staff | undefined, action: string, entity: string, before?: unknown, after?: unknown) {
  await c.auditLog.insertOne({ _id: newId("a"), at: nowIso(), who: who?.name ?? "system", action, entity, before, after });
  // Keep the log bounded, like the mock did (500 there; more room here).
  if (Math.random() < 0.02) {
    const cutoff = await c.auditLog.find().sort({ at: -1 }).skip(AUDIT_KEEP).limit(1).next();
    if (cutoff) await c.auditLog.deleteMany({ at: { $lte: cutoff.at } });
  }
}
