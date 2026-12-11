import { createApp } from "./app";
import { collections, connect, ensureIndexes } from "./db";
import { env } from "./env";
import { expireUnpaidOrders } from "./orders";
import { sweepUnorderedFiles } from "./printFiles";
import { createFast2SmsSender } from "./sms";
import { parseCloudinaryUrl } from "./cloudinary";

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

const sms = env.fast2smsApiKey ? createFast2SmsSender({ apiKey: env.fast2smsApiKey }) : undefined;
console.log(sms ? `SMS: student login codes are sent via ${sms.describe}` : "SMS: FAST2SMS_API_KEY is not set, so student login codes are only printed in this log.");

const cloudinary = parseCloudinaryUrl(env.cloudinaryUrl);
if (env.cloudinaryUrl && !cloudinary) console.error("CLOUDINARY_URL should look like cloudinary://<api key>:<api secret>@<cloud name>");
console.log(cloudinary ? `Photos: product photos upload to Cloudinary (${cloudinary.cloudName})` : "Photos: CLOUDINARY_URL is not set, so admins can't upload product photos.");

const app = createApp(c, {
  jwtSecret: env.jwtSecret, otpDevCode: env.otpDevCode, corsOrigins: env.corsOrigins, payments: env.payments,
  storageLimitMb: env.storageLimitMb, sendOtp: sms?.sendOtp, cloudinary,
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
  if (env.payments === "simulated") console.log("PAYMENT_MODE=simulated: UPI/card payments are approved without a real gateway.");
  if (env.otpDevCode) console.log("WARNING: every student login code is the same fixed test code. Set FAST2SMS_API_KEY (and remove OTP_DEV_CODE) before real use.");
});

const shutdown = () => { clearInterval(sweeper); clearInterval(fileSweeper); server.close(() => client.close().then(() => process.exit(0))); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
