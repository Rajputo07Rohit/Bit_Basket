/**
 * End-to-end API tests against a real MongoDB database (MONGODB_TEST_DB, wiped and re-seeded first).
 * Run: pnpm --filter backend test
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import request from "supertest";
import type { Express } from "express";
import type { MongoClient } from "mongodb";
import { createApp } from "../src/app";
import { collections, connect, type Collections } from "../src/db";
import { env } from "../src/env";
import { seed } from "../src/seed";

const PW = "test-password-1";
let app: Express;
let client: MongoClient;
let c: Collections;

before(async () => {
  assert.notEqual(env.testDbName, env.dbName, "Test database must differ from the real one");
  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db, { staffPassword: PW });
  c = collections(conn.db);
  app = createApp(c, { jwtSecret: "test-secret" });
});
after(async () => { await client?.close(); });

async function login(email: string, password = PW) {
  const res = await request(app).post("/api/auth/staff/login").send({ email, password }).expect(200);
  return res.body.token as string;
}
const tokens: Record<string, string> = {};
const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

describe("staff login", () => {
  test("email and password return the staff profile and a 2-day token, never the hash", async () => {
    const r = await request(app).post("/api/auth/staff/login").send({ email: "Admin@BitBasket.in ", password: PW }).expect(200);
    assert.equal(r.body.staff.role, "super_admin");
    assert.equal(r.body.staff.passwordHash, undefined);
    assert.equal(r.body.staff.hasPassword, true);
    const { exp, iat } = JSON.parse(Buffer.from(r.body.token.split(".")[1], "base64url").toString());
    assert.equal(exp - iat, 2 * 24 * 3600);
    tokens.admin = r.body.token;
  });

  test("wrong password and unknown email get the same answer", async () => {
    const a = await request(app).post("/api/auth/staff/login").send({ email: "admin@bitbasket.in", password: "nope-nope" }).expect(401);
    const b = await request(app).post("/api/auth/staff/login").send({ email: "nobody@bitbasket.in", password: PW }).expect(401);
    assert.equal(a.body.error, b.body.error);
  });

  test("5 wrong passwords lock the account for a while", async () => {
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/staff/login").send({ email: "neha@bitbasket.in", password: "wrong-pass" }).expect(401);
    const r = await request(app).post("/api/auth/staff/login").send({ email: "neha@bitbasket.in", password: PW }).expect(429);
    assert.match(r.body.error, /Try again in 15 minutes/);
    await c.staff.updateOne({ email: "neha@bitbasket.in" }, { $unset: { lockedUntil: "" } });
  });

  test("changing your own password keeps this session and ends the others", async () => {
    const other = await login("pooja@bitbasket.in");
    const me = await login("pooja@bitbasket.in");
    const bad = await request(app).post("/api/auth/staff/password").set({ Authorization: `Bearer ${me}` }).send({ current: "wrong-one", next: "brand-new-pw" }).expect(400);
    assert.match(bad.body.error, /Current password/);
    await request(app).post("/api/auth/staff/password").set({ Authorization: `Bearer ${me}` }).send({ current: PW, next: "short" }).expect(400);
    // Tokens record whole seconds, so let the old ones be clearly older than the change.
    await new Promise(r => setTimeout(r, 1100));
    const r = await request(app).post("/api/auth/staff/password").set({ Authorization: `Bearer ${me}` }).send({ current: PW, next: "brand-new-pw" }).expect(200);
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${r.body.token}` }).expect(200);
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${other}` }).expect(401);
    await request(app).post("/api/auth/staff/login").send({ email: "pooja@bitbasket.in", password: PW }).expect(401);
    await login("pooja@bitbasket.in", "brand-new-pw");
    tokens.shopStaff = r.body.token;
  });

  test("seeded staff of every role can log in", async () => {
    tokens.manager = await login("neha@bitbasket.in");
    tokens.printStaff = await login("ravi@bitbasket.in"); // dept_staff, Print only
    tokens.rider = await login("sunil@bitbasket.in"); // delivery
  });

  test("requests without a valid token are refused", async () => {
    await request(app).get("/api/orders").expect(401);
    await request(app).get("/api/orders").set({ Authorization: "Bearer junk" }).expect(401);
  });
});

describe("role access", () => {
  test("manager can't open super-admin areas", async () => {
    await request(app).get("/api/audit").set(as("manager")).expect(403);
    await request(app).put("/api/settings").set(as("manager")).send({ codLimit: 1 }).expect(403);
    await request(app).post("/api/staff").set(as("manager")).send({}).expect(403);
  });
  test("department staff can't see dashboards, students or payments refunds", async () => {
    await request(app).get("/api/dashboard").set(as("shopStaff")).expect(403);
    await request(app).get("/api/users").set(as("shopStaff")).expect(403);
    await request(app).post("/api/orders/o1/refund").set(as("shopStaff")).expect(403);
  });
  test("delivery staff can't edit products", async () => {
    await request(app).post("/api/products").set(as("rider")).send({}).expect(403);
  });
});

describe("departments", () => {
  test("manager can close a department and it is audited", async () => {
    const r = await request(app).patch("/api/departments/d2").set(as("manager")).send({ isOpen: false, etaMinutes: 35 }).expect(200);
    assert.equal(r.body.isOpen, false);
    assert.equal(r.body.etaMinutes, 35);
    const log = await c.auditLog.findOne({ action: "department.update" });
    assert.equal(log?.who, "Neha Verma");
    await request(app).patch("/api/departments/d2").set(as("manager")).send({ isOpen: true }).expect(200);
  });
  test("bad values are rejected", async () => {
    const r = await request(app).patch("/api/departments/d2").set(as("manager")).send({ opensAt: "25:00" }).expect(400);
    assert.match(r.body.error, /opensAt/);
    await request(app).patch("/api/departments/d2").set(as("manager")).send({ slug: "x" }).expect(400);
  });
});

describe("product photos", () => {
  test("only staff can sign an upload; it needs CLOUDINARY_URL; the secret never leaves the server", async () => {
    await request(app).post("/api/product-images/sign").expect(401);
    await request(app).post("/api/product-images/sign").set(as("rider")).expect(403);
    const off = await request(app).post("/api/product-images/sign").set(as("shopStaff")).expect(503);
    assert.match(off.body.error, /CLOUDINARY_URL/);
    const withPhotos = createApp(c, { jwtSecret: "test-secret", cloudinary: { cloudName: "demo", apiKey: "111", apiSecret: "shh" } });
    const r = await request(withPhotos).post("/api/product-images/sign").set(as("shopStaff")).expect(200);
    assert.equal(r.body.cloudName, "demo");
    assert.equal(r.body.folder, "bitbasket/products");
    assert.match(r.body.signature, /^[0-9a-f]{40}$/);
    assert.ok(!JSON.stringify(r.body).includes("shh"));
  });
});

describe("products and stock", () => {
  const base = { slug: "test-stapler", name: "Test Stapler", departmentId: "d2", price: 9000, mrp: 10000, stock: 5, lowStockAt: 2, unit: "1 pc", image: "", tags: ["Stapler"], isActive: true };
  let id = "";

  test("create, then edit, a product", async () => {
    const r = await request(app).post("/api/products").set(as("shopStaff")).send(base).expect(201);
    id = r.body.id;
    assert.deepEqual(r.body.tags, ["stapler"]);
    const r2 = await request(app).post("/api/products").set(as("shopStaff")).send({ ...base, id, price: 8500 }).expect(200);
    assert.equal(r2.body.price, 8500);
    const got = await request(app).get(`/api/products/test-stapler`).expect(200);
    assert.equal(got.body.price, 8500);
  });
  test("duplicate slug and MRP below price are refused", async () => {
    await request(app).post("/api/products").set(as("admin")).send({ ...base }).expect(409);
    const r = await request(app).post("/api/products").set(as("admin")).send({ ...base, slug: "other", mrp: 100 }).expect(400);
    assert.match(r.body.error, /MRP/);
  });
  test("department staff can't touch another department's products", async () => {
    await request(app).post("/api/products").set(as("printStaff")).send({ ...base, slug: "x-1" }).expect(403);
    await request(app).post(`/api/products/${id}/stock`).set(as("printStaff")).send({ change: 1, reason: "restock" }).expect(403);
  });
  test("stock adjustments are logged, never go below zero, and services are refused", async () => {
    const r = await request(app).post(`/api/products/${id}/stock`).set(as("admin")).send({ change: -50, reason: "damaged" }).expect(200);
    assert.equal(r.body.stock, 0);
    await request(app).post(`/api/products/${id}/stock`).set(as("admin")).send({ change: 12, reason: "restock" }).expect(200);
    const hist = await request(app).get(`/api/stock-movements?productId=${id}`).set(as("admin")).expect(200);
    assert.deepEqual(hist.body.map((m: { change: number }) => m.change), [12, -50]);
    assert.equal(hist.body[0].by, "Super Admin");
    await request(app).post("/api/products/p4/stock").set(as("admin")).send({ change: 1, reason: "restock" }).expect(400);
  });
  test("permanent delete removes the product and its stock history; managers only", async () => {
    const body = { slug: "test-purge-me", name: "Purge Me", departmentId: "d2", price: 100, mrp: 100, stock: 3, lowStockAt: 1, unit: "1 pc", image: "", tags: [], isActive: true };
    const p = (await request(app).post("/api/products").set(as("admin")).send(body).expect(201)).body;
    await request(app).post(`/api/products/${p.id}/stock`).set(as("admin")).send({ change: 2, reason: "restock" }).expect(200);
    await request(app).delete(`/api/products/${p.id}?permanent=true`).set(as("shopStaff")).expect(403);
    await request(app).delete(`/api/products/${p.id}?permanent=true`).set(as("manager")).expect(204);
    await request(app).get(`/api/products/${p.id}`).set(as("admin")).expect(404);
    assert.equal(await c.stockMovements.countDocuments({ productId: p.id }), 0);
    assert.ok(await c.auditLog.findOne({ action: "product.purge", entity: "Purge Me" }));
  });
  test("archiving hides it from the shop but not from staff", async () => {
    await request(app).delete(`/api/products/${id}`).set(as("admin")).expect(204);
    await request(app).get("/api/products/test-stapler").expect(404);
    const all = await request(app).get("/api/products?includeInactive=true").set(as("admin")).expect(200);
    assert.ok(all.body.some((p: { id: string; isActive: boolean }) => p.id === id && !p.isActive));
    const pub = await request(app).get("/api/products?includeInactive=true").expect(200);
    assert.ok(!pub.body.some((p: { id: string }) => p.id === id));
  });
  test("search and department filters", async () => {
    const r = await request(app).get("/api/products?dept=stationery&q=NOTEBOOK").expect(200);
    assert.ok(r.body.length >= 2);
    assert.ok(r.body.every((p: { departmentId: string }) => p.departmentId === "d2"));
  });
});

describe("orders", () => {
  test("lists are scoped to the staff member's departments", async () => {
    const all = await request(app).get("/api/orders").set(as("admin")).expect(200);
    const mine = await request(app).get("/api/orders").set(as("printStaff")).expect(200);
    assert.ok(all.body.length > mine.body.length);
    assert.ok(mine.body.every((o: { departmentId: string }) => o.departmentId === "d1"));
    assert.ok(all.body[0].customer?.name, "orders include the customer's name");
    await request(app).get("/api/orders/o2").set(as("printStaff")).expect(404); // Hostel order
  });

  test("status moves forward only, and is audited", async () => {
    const r = await request(app).patch("/api/orders/o2/status").set(as("shopStaff")).send({ status: "accepted" }).expect(200);
    assert.equal(r.body.status, "accepted");
    assert.equal(r.body.statusHistory.at(-1).status, "accepted");
    await request(app).patch("/api/orders/o2/status").set(as("shopStaff")).send({ status: "placed" }).expect(400);
    assert.ok(await c.auditLog.findOne({ action: "order.status", entity: "BB10246" }));
  });

  test("cancelling puts stock back and refunds paid orders", async () => {
    const before = (await c.products.findOne({ _id: "p1" }))!.stock;
    const r = await request(app).patch("/api/orders/o1/status").set(as("admin")).send({ status: "cancelled" }).expect(200);
    assert.equal(r.body.paymentStatus, "refunded");
    assert.equal((await c.products.findOne({ _id: "p1" }))!.stock, before + 2);
    await request(app).patch("/api/orders/o1/status").set(as("admin")).send({ status: "delivered" }).expect(400);
  });

  test("assigning a rider to a ready order sends it out; the rider can deliver it and COD becomes paid", async () => {
    await request(app).patch("/api/orders/o2/status").set(as("shopStaff")).send({ status: "ready" }).expect(200);
    await request(app).post("/api/orders/o2/assign").set(as("shopStaff")).send({ staffId: "s3" }).expect(400); // not a rider
    const a = await request(app).post("/api/orders/o2/assign").set(as("shopStaff")).send({ staffId: "s5" }).expect(200);
    assert.equal(a.body.status, "out_for_delivery");
    assert.equal(a.body.assignedTo, "s5");

    const riderList = await request(app).get("/api/orders").set(as("rider")).expect(200);
    assert.ok(riderList.body.every((o: { assignedTo: string }) => o.assignedTo === "s5"));
    await request(app).patch("/api/orders/o2/status").set(as("rider")).send({ status: "cancelled" }).expect(403);
    const d = await request(app).patch("/api/orders/o2/status").set(as("rider")).send({ status: "delivered" }).expect(200);
    assert.equal(d.body.paymentStatus, "paid");
    // Another rider can't see it.
    const other = await login("manoj@bitbasket.in");
    await request(app).get("/api/orders/o2").set({ Authorization: `Bearer ${other}` }).expect(404);
  });

  test("refunds: paid only, once", async () => {
    const r = await request(app).post("/api/orders/o4/refund").set(as("manager")).expect(200);
    assert.equal(r.body.paymentStatus, "refunded");
    await request(app).post("/api/orders/o4/refund").set(as("manager")).expect(400);
  });

  test("filters by status and order number", async () => {
    const r = await request(app).get("/api/orders?status=placed,accepted&q=bb10").set(as("admin")).expect(200);
    assert.ok(r.body.every((o: { status: string }) => ["placed", "accepted"].includes(o.status)));
    await request(app).get("/api/orders?status=bogus").set(as("admin")).expect(400);
  });
});

describe("print jobs", () => {
  test("only Print staff (and managers) see the queue; jobs move forward", async () => {
    await request(app).get("/api/print-jobs").set(as("shopStaff")).expect(403);
    const r = await request(app).get("/api/print-jobs").set(as("printStaff")).expect(200);
    const queued = r.body.find((j: { status: string }) => j.status === "queued");
    assert.ok(queued.orderNo);
    const u = await request(app).patch(`/api/print-jobs/${queued.id}`).set(as("printStaff")).send({ status: "printing" }).expect(200);
    assert.equal(u.body.status, "printing");
    await request(app).patch(`/api/print-jobs/${queued.id}`).set(as("printStaff")).send({ status: "queued" }).expect(400);
  });
});

describe("students, staff, settings", () => {
  test("search students and block cash on delivery", async () => {
    const r = await request(app).get("/api/users?q=aarav").set(as("manager")).expect(200);
    assert.equal(r.body.length, 1);
    assert.ok(r.body[0].orderCount >= 1);
    const b = await request(app).patch(`/api/users/${r.body[0].id}/cod`).set(as("manager")).send({ blocked: true }).expect(200);
    assert.equal(b.body.codBlocked, true);
  });

  test("super admin adds staff with a password; they log in; deactivating them ends their session", async () => {
    const body = { name: "New Rider", email: "New.Rider@Gmail.com", role: "delivery", departmentIds: [], phone: "9000000099", isActive: true };
    const noPw = await request(app).post("/api/staff").set(as("admin")).send(body).expect(400);
    assert.match(noPw.body.error, /password/);
    const r = await request(app).post("/api/staff").set(as("admin")).send({ ...body, password: "rider-pass-1" }).expect(201);
    assert.equal(r.body.email, "new.rider@gmail.com");
    assert.equal(r.body.hasPassword, true);
    assert.equal(r.body.passwordHash, undefined);
    await request(app).post("/api/staff").set(as("admin")).send({ ...body, name: "Dup", password: "rider-pass-1" }).expect(409); // same email twice
    const t = await login("new.rider@gmail.com", "rider-pass-1");
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${t}` }).expect(200);
    // Editing without a password keeps the old one.
    await request(app).post("/api/staff").set(as("admin")).send({ ...body, id: r.body.id, name: "New Rider 2" }).expect(200);
    await login("new.rider@gmail.com", "rider-pass-1");
    await request(app).post("/api/staff").set(as("admin")).send({ ...body, id: r.body.id, isActive: false }).expect(200);
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${t}` }).expect(401);
    await request(app).post("/api/auth/staff/login").send({ email: "new.rider@gmail.com", password: "rider-pass-1" }).expect(401);
  });

  test("a super admin resets a password: old sessions end, the lock is lifted", async () => {
    const old = await login("manoj@bitbasket.in");
    for (let i = 0; i < 5; i++) await request(app).post("/api/auth/staff/login").send({ email: "manoj@bitbasket.in", password: "guess-guess" }).expect(401);
    const s = (await request(app).get("/api/staff").set(as("admin")).expect(200)).body.find((x: { email: string }) => x.email === "manoj@bitbasket.in");
    await new Promise(r => setTimeout(r, 1100));
    const { hasPassword: _h, ...edit } = s;
    await request(app).post("/api/staff").set(as("admin")).send({ ...edit, password: "fresh-pass-9" }).expect(200);
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${old}` }).expect(401);
    await login("manoj@bitbasket.in", "fresh-pass-9");
    const log = await c.auditLog.findOne({ action: "staff.password", entity: "manoj@bitbasket.in" });
    assert.equal(log?.who, "Super Admin");
  });

  test("delete staff: not yourself, not a rider with deliveries; deleting logs them out", async () => {
    const me = (await request(app).get("/api/staff").set(as("admin")).expect(200)).body.find((s: { role: string }) => s.role === "super_admin");
    const self = await request(app).delete(`/api/staff/${me.id}`).set(as("admin")).expect(400);
    assert.match(self.body.error, /your own account/);
    await request(app).delete("/api/staff/s2").set(as("manager")).expect(403);

    // A rider with an order on the way can't be deleted.
    await c.orders.updateOne({ _id: "o3" }, { $set: { assignedTo: "s5", status: "out_for_delivery" } });
    const busy = await request(app).delete("/api/staff/s5").set(as("admin")).expect(400);
    assert.match(busy.body.error, /Reassign/);

    const body = { name: "Temp", email: "temp.staff@gmail.com", role: "manager", departmentIds: ["d1", "d2", "d3", "d4"], phone: "9000000077", isActive: true };
    const created = await request(app).post("/api/staff").set(as("admin")).send({ ...body, password: PW }).expect(201);
    const t = await login("temp.staff@gmail.com");
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${t}` }).expect(200);
    await request(app).delete(`/api/staff/${created.body.id}`).set(as("admin")).expect(204);
    await request(app).get("/api/orders").set({ Authorization: `Bearer ${t}` }).expect(401);
    await request(app).post("/api/auth/staff/login").send({ email: "temp.staff@gmail.com", password: PW }).expect(401);
    await request(app).delete(`/api/staff/${created.body.id}`).set(as("admin")).expect(404);
    const log = await c.auditLog.findOne({ action: "staff.delete", entity: "temp.staff@gmail.com" });
    assert.equal(log?.who, "Super Admin");
  });

  test("the last super admin can't be demoted", async () => {
    const me = (await request(app).get("/api/staff").set(as("admin")).expect(200)).body.find((s: { role: string }) => s.role === "super_admin");
    const r = await request(app).post("/api/staff").set(as("admin")).send({ ...me, role: "manager" }).expect(400);
    assert.match(r.body.error, /super admin/);
  });

  test("settings save and are audited", async () => {
    const r = await request(app).put("/api/settings").set(as("admin")).send({ codLimit: 80000, announcement: "Closed Sunday" }).expect(200);
    assert.equal(r.body.codLimit, 80000);
    assert.equal(r.body.deliveryFee, 1000);
    await request(app).put("/api/settings").set(as("admin")).send({ codLimit: -1 }).expect(400);
    const audit = await request(app).get("/api/audit").set(as("admin")).expect(200);
    assert.equal(audit.body[0].action, "settings.update");
  });

  test("a new delivery fee applies to every department; delivery time is a setting", async () => {
    const r = await request(app).put("/api/settings").set(as("admin")).send({ deliveryFee: 1500, etaMinutes: 12 }).expect(200);
    assert.equal(r.body.etaMinutes, 12);
    const depts = await request(app).get("/api/departments").expect(200);
    assert.ok(depts.body.every((d: { deliveryFee: number }) => d.deliveryFee === 1500));
    assert.equal((await request(app).get("/api/settings").expect(200)).body.etaMinutes, 12);
    await request(app).put("/api/settings").set(as("admin")).send({ etaMinutes: 0 }).expect(400);
  });

  test("saving the same delivery fee again brings departments that drifted back in line", async () => {
    await c.departments.updateOne({ _id: "d1" }, { $set: { deliveryFee: 1000 } });
    await request(app).put("/api/settings").set(as("admin")).send({ deliveryFee: 1500 }).expect(200);
    const depts = await request(app).get("/api/departments").expect(200);
    assert.ok(depts.body.every((d: { deliveryFee: number }) => d.deliveryFee === 1500));
  });

  test("store switch: closed turns every department off for students, rush adds minutes", async () => {
    await request(app).put("/api/settings").set(as("manager")).send({ storeMode: "closed" }).expect(403);
    await request(app).put("/api/settings").set(as("admin")).send({ storeMode: "sleepy" }).expect(400);
    const saved = await request(app).get("/api/departments").set(as("admin")).expect(200);

    await request(app).put("/api/settings").set(as("admin")).send({ storeMode: "closed" }).expect(200);
    const closed = await request(app).get("/api/departments").expect(200);
    assert.ok(closed.body.every((d: { isOpen: boolean; storeClosed?: boolean }) => !d.isOpen && d.storeClosed));
    // Staff still see the departments as saved.
    assert.deepEqual((await request(app).get("/api/departments").set(as("admin")).expect(200)).body, saved.body);

    await request(app).put("/api/settings").set(as("admin")).send({ storeMode: "rush", rushExtraMinutes: 20 }).expect(200);
    const rush = await request(app).get("/api/departments").expect(200);
    rush.body.forEach((d: { etaMinutes: number; isOpen: boolean }, i: number) => {
      assert.equal(d.etaMinutes, saved.body[i].etaMinutes + 20);
      assert.equal(d.isOpen, saved.body[i].isOpen);
    });

    await request(app).put("/api/settings").set(as("admin")).send({ storeMode: "open" }).expect(200);
    assert.deepEqual((await request(app).get("/api/departments").expect(200)).body, saved.body);
  });
});

describe("reports", () => {
  test("dashboard has 7 days of revenue, low stock and recent orders", async () => {
    // The newest sample order is ~10 minutes old; use its day so the test also passes just after midnight.
    const newest = await c.orders.find().sort({ createdAt: -1 }).limit(1).next();
    const day = new Date(newest!.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const r = await request(app).get(`/api/dashboard?date=${day}`).set(as("manager")).expect(200);
    assert.equal(r.body.revenueByDept.length, 7);
    assert.ok(r.body.revenueByDept.some((d: Record<string, number>) => d.stationery + d.hostel + d.print + d.food > 0), "seeded orders fall in the last week");
    assert.ok(r.body.lowStock.some((p: { id: string }) => p.id === "p2"));
    assert.ok(r.body.lowStock.every((p: { stock: number }) => p.stock < 9999));
    assert.equal(r.body.recentOrders.length, 8);
  });
  test("daily stats cover the last week", async () => {
    const r = await request(app).get("/api/stats?days=8").set(as("manager")).expect(200);
    assert.ok(r.body.length >= 7);
    assert.ok(r.body.every((d: { byDept: object }) => "food" in d.byDept));
  });
});
