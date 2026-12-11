/**
 * Sets a staff member's password from the command line. Use it once after switching to password
 * login (accounts made before that have none), or if every super admin is locked out.
 *
 *   pnpm --filter backend set-password admin@example.com
 *
 * It asks for the new password (or reads STAFF_PASSWORD), unlocks the account and logs out its
 * old sessions.
 */
import { createInterface } from "node:readline/promises";
import { collections, connect } from "./db";
import { env } from "./env";
import { newPasswordFields, passwordRule } from "./passwords";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: pnpm --filter backend set-password <staff email>");
  process.exit(1);
}
let password = process.env.STAFF_PASSWORD;
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question(`New password for ${email}: `);
  rl.close();
}
const ok = passwordRule.safeParse(password);
if (!ok.success) {
  console.error(ok.error.issues[0].message);
  process.exit(1);
}

const { client, db } = await connect(env.mongoUri, env.dbName);
try {
  const c = collections(db);
  const r = await c.staff.updateOne({ email },
    { $set: await newPasswordFields(password), $unset: { loginFails: "", lockedUntil: "" } });
  if (!r.matchedCount) {
    console.error(`No staff account uses ${email} in database "${env.dbName}".`);
    process.exitCode = 1;
  } else {
    console.log(`Password set for ${email}. They can log in at /admin/login.`);
  }
} finally {
  await client.close();
}
