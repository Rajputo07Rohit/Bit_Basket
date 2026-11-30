import nodemailer from "nodemailer";

export interface SmtpConfig {
  host: string; port: number; user?: string; pass?: string;
  /** e.g. "BIT Basket <no-reply@yourdomain.in>". Gmail requires this to be your Gmail address. */
  from: string;
  /** true for port 465 (implicit TLS); false for 587/25 (STARTTLS when offered). */
  secure?: boolean;
}

/** Sends login codes by email over any SMTP provider (Gmail, Brevo, Resend, Zoho…). */
export function createOtpMailer(cfg: SmtpConfig) {
  const transport = nodemailer.createTransport({
    host: cfg.host, port: cfg.port, secure: cfg.secure ?? cfg.port === 465,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });

  async function sendOtp(email: string, code: string) {
    const spaced = code.split("").join(" ");
    await transport.sendMail({
      from: cfg.from,
      to: email,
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
    });
  }

  /** Checks the SMTP login at startup so a typo shows up in the log, not at the first login. */
  const verify = () => transport.verify();
  const close = () => transport.close();

  return { sendOtp, verify, close };
}
