/**
 * Login codes by SMS through Fast2SMS's OTP route (https://www.fast2sms.com). That route uses
 * Fast2SMS's own approved template ("... is your verification code"), so no DLT template
 * registration is needed. Students get the code on their phone; nothing is emailed.
 */
export interface SmsSender {
  /** Where codes are sent from, for the startup log. */
  describe: string;
  sendOtp: (phone: string, code: string) => Promise<void>;
}

export interface Fast2SmsConfig {
  apiKey: string;
  /** Overridable for tests. */
  url?: string;
}

export function createFast2SmsSender({ apiKey, url = "https://www.fast2sms.com/dev/bulkV2" }: Fast2SmsConfig): SmsSender {
  return {
    describe: "Fast2SMS",
    async sendOtp(phone, code) {
      const res = await fetch(url, {
        method: "POST",
        headers: { authorization: apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ route: "otp", variables_values: code, numbers: phone }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await res.json().catch(() => null) as { return?: boolean; message?: string | string[] } | null;
      if (!res.ok || !data?.return) {
        const msg = Array.isArray(data?.message) ? data.message.join(", ") : data?.message;
        throw new Error(`Fast2SMS ${res.status}: ${msg ?? "no details"}`);
      }
    },
  };
}
