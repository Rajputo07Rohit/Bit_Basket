import nodemailer from "nodemailer";

export interface SmtpConfig {
  host: string; port: number; user?: string; pass?: string;
  /** e.g. "BIT Basket <no-reply@yourdomain.in>". Gmail requires this to be your Gmail address. */
  from: string;
  /** true for port 465 (implicit TLS); false for 587/25 (STARTTLS when offered). */
  secure?: boolean;
}

/**
 * Brevo's HTTPS API. Use it where outgoing SMTP ports are blocked (e.g. Render's free plan).
 * The key is an API key ("xkeysib-…"), not the SMTP key.
 */
export interface BrevoApiConfig {
  apiKey: string;
  from: string;
  /** Overridable for tests. */
  baseUrl?: string;
}

export interface OtpMailer {
  /** Where codes are sent from, for the startup log. */
  describe: string;
  sendOtp: (email: string, code: string) => Promise<void>;
  /** Checks the login/key at startup so a typo shows up in the log, not at the first login. */
  verify: () => Promise<unknown>;
  close: () => void;
}

/** The login-code email: same content whichever way it's sent. */
function otpMessage(code: string) {
  const spaced = code.split("").join(" ");
  return {
    subject: `${code} is your BIT Basket login code`,
    text: `Your BIT Basket login code is ${code}.\n\nIt expires in 5 minutes. If you didn't try to log in, you can ignore this email.`,
    html: `<!doctype html><html><body style="margin:0;background:#f9fafb;font-family:Arial,Helvetica,sans-serif;color:#111827">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" style="max-width:420px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px" cellpadding="0" cellspacing="0">
      <tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:bold;color:#16a34a">BIT Basket</td></tr>
      <tr><td style="padding:8px 28px;font-size:15px;line-height:22px">Your login code is:</td></tr>
      <tr><td style="padding:8px 28px 16px"><div style="font-size:32px;font-weight:bold;letter-spacing:6px;background:#dcfce7;color:#15803d;border-radius:12px;padding:14px 0;text-align:center">${spaced}</div></td></tr>
      <tr><td style="padding:0 28px 28px;font-size:13px;line-height:20px;color:#6b7280">It expires in 5 minutes. If you didn't try to log in, you can ignore this email.</td></tr>
    </table>
  </td></tr></table>
</body></html>`,
  };
}

/** "BIT Basket <codes@x.in>" → { name, email }; a bare address works too. */
export function parseFrom(from: string) {
  const m = from.trim().replace(/^"|"$/g, "").match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { name: undefined, email: from.trim() };
}

/** Sends login codes over any SMTP provider (Gmail, Brevo, Resend, Zoho…). */
export function createOtpMailer(cfg: SmtpConfig): OtpMailer {
  const transport = nodemailer.createTransport({
    host: cfg.host, port: cfg.port, secure: cfg.secure ?? cfg.port === 465,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
  return {
    describe: `SMTP ${cfg.host}:${cfg.port} from ${cfg.from}`,
    sendOtp: async (email, code) => { await transport.sendMail({ from: cfg.from, to: email, ...otpMessage(code) }); },
    verify: () => transport.verify(),
    close: () => transport.close(),
  };
}

/** Sends login codes through Brevo's HTTPS API (port 443, never blocked by hosts). */
export function createBrevoApiMailer(cfg: BrevoApiConfig): OtpMailer {
  const base = (cfg.baseUrl ?? "https://api.brevo.com").replace(/\/$/, "");
  const sender = parseFrom(cfg.from);
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers: { "api-key": cfg.apiKey, accept: "application/json", "content-type": "application/json", ...init.headers },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { message?: string; code?: string };
      throw new Error(`Brevo API ${res.status}: ${body.message ?? body.code ?? res.statusText}`);
    }
    return res.json().catch(() => ({}));
  };
  return {
    describe: `Brevo API from ${cfg.from}`,
    sendOtp: async (email, code) => {
      const m = otpMessage(code);
      await call("/v3/smtp/email", {
        method: "POST",
        body: JSON.stringify({ sender, to: [{ email }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
      });
    },
    verify: () => call("/v3/account"),
    close: () => {},
  };
}
