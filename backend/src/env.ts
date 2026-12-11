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
  /** TEMPORARY, for testing: until TWOFACTOR_API_KEY is set, every student's login code is 123456. */
  otpDevCode: process.env.OTP_DEV_CODE || (process.env.TWOFACTOR_API_KEY?.trim() ? undefined : "123456"),
  /** Cash on delivery only until Cashfree is connected. Fake payments are for local testing, never on Render. */
  payments: (process.env.PAYMENT_MODE === "simulated" && !process.env.RENDER ? "simulated" : "off") as "simulated" | "off",
  /** 2Factor (2factor.in) API key: students' login codes go out by SMS. Without it, codes only go to the server log. */
  twoFactorApiKey: process.env.TWOFACTOR_API_KEY?.trim() || undefined,
  /** `cloudinary://<key>:<secret>@<cloud name>` from the Cloudinary dashboard. Product photo uploads. */
  cloudinaryUrl: process.env.CLOUDINARY_URL?.trim() || undefined,
  corsOrigins: (process.env.CORS_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean),
};
