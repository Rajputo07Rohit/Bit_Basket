function required(name: string) {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing ${name}. Copy backend/.env.example to backend/.env and fill it in.`);
    process.exit(1);
  }
  return v;
}

export const env = {
  mongoUri: required("MONGODB_URI"),
  dbName: process.env.MONGODB_DB || "bitbasket",
  testDbName: process.env.MONGODB_TEST_DB || "bitbasket_test",
  jwtSecret: required("JWT_SECRET"),
  port: Number(process.env.PORT) || 4000,
  /** Database size limit in MB; 512 on MongoDB Atlas's free plan. */
  storageLimitMb: Number(process.env.STORAGE_LIMIT_MB) || undefined,
  otpDevCode: process.env.OTP_DEV_CODE || undefined,
  /** e.g. "@bitmesra.ac.in". Empty = any email can log in as a student. */
  studentEmailDomain: process.env.STUDENT_EMAIL_DOMAIN?.trim().toLowerCase() || undefined,
  payments: (process.env.PAYMENT_MODE === "off" ? "off" : "simulated") as "simulated" | "off",
  /**
   * Brevo HTTPS API key ("xkeysib-…"). Takes priority over SMTP; use it where SMTP ports are
   * blocked (Render's free plan). Needs MAIL_FROM.
   */
  brevoApiKey: process.env.BREVO_API_KEY?.trim() || undefined,
  mailFrom: process.env.MAIL_FROM || process.env.SMTP_USER || "BIT Basket <no-reply@localhost>",
  /** Set SMTP_HOST (and friends) to email login codes. Without it, codes only go to the server log. */
  smtp: process.env.SMTP_HOST ? {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || undefined,
    pass: process.env.SMTP_PASS || undefined,
    from: process.env.MAIL_FROM || process.env.SMTP_USER || "BIT Basket <no-reply@localhost>",
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : undefined,
  } : undefined,
  corsOrigins: (process.env.CORS_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean),
};
