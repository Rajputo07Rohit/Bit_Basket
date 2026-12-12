/**
 * Loads the starter data (the same sample data the mock build uses) into MongoDB.
 *
 *   pnpm --filter backend seed           # only if the database is empty
 *   pnpm --filter backend seed --reset   # wipe the BitBasket collections and reload
 *
 * Sample timestamps are shifted so the newest sample order was placed about 10 minutes ago.
 */
import { randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { departments } from "@bit/shared/mock/departments";
import { products } from "@bit/shared/mock/products";
import { orders } from "@bit/shared/mock/orders";
import { users } from "@bit/shared/mock/users";
import { staff } from "@bit/shared/mock/staff";
import { printJobs } from "@bit/shared/mock/printJobs";
import { stats } from "@bit/shared/mock/stats";
import { COD_LIMIT, DEFAULT_ETA_MINUTES, DEFAULT_RUSH_EXTRA_MINUTES, DELIVERY_FEE, MIN_ORDER } from "@bit/shared/constants";
import { collections, ensureIndexes, type Collections } from "./db";
import { ymd } from "./http";
import { hashPassword } from "./passwords";


const toDoc = <T extends { id: string }>({ id, ...rest }: T) => ({ _id: id, ...rest });

/**
 * `adminPassword` is the super admin's; `staffPassword` (tests) is given to every sample staff
 * member. Staff without one can't log in until a super admin sets it on the Staff page.
 */
export async function seed(db: Db, { now = new Date(), adminEmail, adminPassword, staffPassword }: {
  now?: Date; adminEmail?: string; adminPassword?: string; staffPassword?: string;
} = {}) {
  const c: Collections = collections(db);
  const newest = Math.max(...orders.map(o => new Date(o.createdAt).getTime()));
  const shiftMs = now.getTime() - 10 * 60_000 - newest;
  const shift = (iso: string) => new Date(new Date(iso).getTime() + shiftMs).toISOString();
  const shiftDate = (d: string) => ymd(new Date(new Date(`${d}T12:00:00+05:30`).getTime() + shiftMs));

  await Promise.all(Object.values(c).filter(col => typeof col !== "function").map(col => ("deleteMany" in col ? col.deleteMany({}) : col.drop().catch(() => { /* empty bucket */ }))));
  await ensureIndexes(c);

  await c.departments.insertMany(departments.map(toDoc));
  await c.products.insertMany(products.map(toDoc));
  await c.users.insertMany(users.map(toDoc));
  await c.orders.insertMany(orders.map(o => toDoc({
    ...o,
    createdAt: shift(o.createdAt),
    statusHistory: o.statusHistory.map(h => ({ ...h, at: shift(h.at) })),
  })));
  await c.printJobs.insertMany(printJobs.map(j => toDoc({ ...j, createdAt: shift(j.createdAt) })));
  await c.dailyStats.insertMany(stats.map(s => ({ _id: shiftDate(s.date), byDept: s.byDept })));
  // adminEmail (ADMIN_EMAIL when run as a script) replaces the sample super admin's address,
  // so login codes reach a real inbox. Tests leave it unset.
  adminEmail = adminEmail?.trim().toLowerCase() || undefined;
  const shared = staffPassword ? await hashPassword(staffPassword) : undefined;
  const admin = adminPassword ? await hashPassword(adminPassword) : shared;
  await c.staff.insertMany(staff.map(s => {
    const isAdmin = s.role === "super_admin";
    const passwordHash = isAdmin ? admin : shared;
    return { ...toDoc(isAdmin && adminEmail ? { ...s, email: adminEmail } : s), ...(passwordHash && { passwordHash }) };
  }));
  const maxNo = Math.max(...orders.map(o => Number(o.orderNo.slice(2))));
  await c.counters.insertOne({ _id: "orderNo", seq: maxNo });
  await c.settings.insertOne({ _id: "global", deliveryFee: DELIVERY_FEE, minOrder: MIN_ORDER, codLimit: COD_LIMIT, announcement: "", etaMinutes: DEFAULT_ETA_MINUTES, storeMode: "open", rushExtraMinutes: DEFAULT_RUSH_EXTRA_MINUTES });
}

// Run as a script (not when imported by the tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  const { connect } = await import("./db");
  const { env } = await import("./env");
  const reset = process.argv.includes("--reset");
  const { client, db } = await connect(env.mongoUri, env.dbName);
  try {
    const existing = await db.collection("staff").countDocuments();
    if (existing && !reset) {
      console.log(`Database "${env.dbName}" already has data. Run with --reset to wipe it and reload the starter data.`);
    } else {
      const given = process.env.ADMIN_PASSWORD;
      const adminPassword = given || randomBytes(9).toString("base64url");
      await seed(db, { adminEmail: process.env.ADMIN_EMAIL, adminPassword });
      console.log(`Seeded "${env.dbName}".`);
      console.log(`  Super admin: ${process.env.ADMIN_EMAIL || "admin@bitbasket.in"}, password ${given ? "from ADMIN_PASSWORD" : adminPassword}`);
      console.log("  Set the other staff members' passwords on the admin Staff page.");
    }
  } finally {
    await client.close();
  }
}
