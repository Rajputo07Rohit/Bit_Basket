import { createApp } from "./app";
import { collections, connect, ensureIndexes } from "./db";
import { env } from "./env";
import { expireUnpaidOrders } from "./orders";
import { sweepUnorderedFiles } from "./printFiles";
import { createBrevoApiMailer, createOtpMailer } from "./mailer";

const { client, db } = await connect(env.mongoUri, env.dbName).catch((e: Error) => {
  const tls = /SSL alert number 80|tlsv1 alert internal error/.test(String((e as { cause?: unknown }).cause ?? e.message));
  const dns = /ENOTFOUND|EAI_AGAIN/.test(String((e as { cause?: unknown }).cause ?? e.message));
  console.error(`\nCan't connect to MongoDB: ${e.message.split("\n")[0]}`);
  if (tls) console.error("→ Atlas refused this computer. Add your current IP in Atlas → Network Access (your IP changes when you switch Wi-Fi/mobile data).");
  else if (dns) console.error("→ No internet, or the cluster address in MONGODB_URI is wrong.");
  console.error("The server will retry when you save a file (pnpm dev), or restart it.\n");
  process.exit(1);
});
const c = collections(db);
await ensureIndexes(c);

if (!(await c.staff.countDocuments())) {
  console.warn("The database has no staff yet. Run `pnpm --filter backend seed` to load the starter data.");
}

// Brevo's HTTPS API if a key is set (works where SMTP ports are blocked), else SMTP, else log only.
const mailer = env.brevoApiKey ? createBrevoApiMailer({ apiKey: env.brevoApiKey, from: env.mailFrom })
  : env.smtp ? createOtpMailer(env.smtp) : undefined;
if (mailer) {
  mailer.verify()
    .then(() => console.log(`Email: login codes are sent via ${mailer.describe}`))
    .catch(e => console.error(`Email: can't use ${mailer.describe} (${(e as Error).message}). Check BREVO_API_KEY / SMTP_* settings.`));
} else {
  console.log("Email: neither BREVO_API_KEY nor SMTP_HOST is set, so login codes are only printed in this log.");
}

const app = createApp(c, {
  jwtSecret: env.jwtSecret, otpDevCode: env.otpDevCode, corsOrigins: env.corsOrigins, payments: env.payments,
  studentEmailDomain: env.studentEmailDomain, storageLimitMb: env.storageLimitMb,
  sendOtp: mailer?.sendOtp,
});

// Release stock held by online orders that were never paid.
const sweep = () => expireUnpaidOrders(c).then(n => { if (n) console.log(`Cancelled ${n} unpaid order(s) after the payment window`); }).catch(e => console.error("sweep failed", e));
const sweeper = setInterval(sweep, 60_000);
void sweep();
// Delete print uploads that never became an order (abandoned carts).
const fileSweep = () => sweepUnorderedFiles(c).then(n => { if (n) console.log(`Deleted ${n} print upload(s) that were never ordered`); }).catch(e => console.error("file sweep failed", e));
const fileSweeper = setInterval(fileSweep, 10 * 60_000);
void fileSweep();
const server = app.listen(env.port, () => {
  console.log(`BitBasket API on http://localhost:${env.port} (database "${env.dbName}")`);
  console.log(env.studentEmailDomain ? `Students: only ${env.studentEmailDomain} emails can log in.` : "Students: any email can log in (STUDENT_EMAIL_DOMAIN is not set).");
  if (env.payments === "simulated") console.log("PAYMENT_MODE=simulated: UPI/card payments are approved without a real gateway.");
  if (env.otpDevCode) console.log("OTP_DEV_CODE is set: every login code is that value. Remove it before real use.");
});

const shutdown = () => { clearInterval(sweeper); clearInterval(fileSweeper); server.close(() => client.close().then(() => process.exit(0))); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
