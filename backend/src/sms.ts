/**
 * Login codes by SMS through 2Factor (https://2factor.in). 2Factor makes up the code, texts it
 * using the account's approved template, and checks what the student types. We only keep the
 * session id it returns. The API key is part of the URL, so never log the URL.
 */
export interface SmsOtp {
  /** Texts a new code to a 10-digit number; returns the session id to check it with. */
  send: (phone: string) => Promise<string>;
  verify: (sessionId: string, code: string) => Promise<"ok" | "wrong" | "expired">;
}

export interface TwoFactorConfig {
  apiKey: string;
  /** SMS template name in the 2Factor dashboard. */
  template?: string;
  /** Overridable for tests. */
  url?: string;
}

export function createTwoFactorOtp({ apiKey, template = "OTP1", url = "https://2factor.in/API/V1" }: TwoFactorConfig): SmsOtp {
  const call = async (...path: string[]) => {
    const res = await fetch([url, apiKey, "SMS", ...path].map((p, i) => (i ? encodeURIComponent(p) : p)).join("/"), {
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => null) as { Status?: string; Details?: string } | null;
    return { ok: res.ok && data?.Status === "Success", details: data?.Details ?? `HTTP ${res.status}` };
  };
  return {
    async send(phone) {
      const r = await call(phone, "AUTOGEN", template);
      if (!r.ok) throw new Error(`2Factor: ${r.details}`);
      return r.details;
    },
    async verify(sessionId, code) {
      const r = await call("VERIFY", sessionId, code);
      // An expired code also comes back as "Success", so only the exact text counts as a match.
      if (r.ok && r.details === "OTP Matched") return "ok";
      if (/expired/i.test(r.details)) return "expired";
      if (/mismatch/i.test(r.details)) return "wrong";
      throw new Error(`2Factor: ${r.details}`);
    },
  };
}
