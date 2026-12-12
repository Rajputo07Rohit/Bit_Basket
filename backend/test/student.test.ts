/**
 * Student (customer app) flows against a real MongoDB test database.
 * Run: pnpm --filter backend test
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import request from "supertest";
import type { Express } from "express";
import { ObjectId, type MongoClient } from "mongodb";
import { createApp } from "../src/app";
import { collections, connect, type Collections } from "../src/db";
import { env } from "../src/env";
import { expireUnpaidOrders, PAYMENT_WINDOW_MS } from "../src/orders";
import { MAX_UNORDERED_PER_STUDENT, sweepUnorderedFiles, UNORDERED_TTL_MS } from "../src/printFiles";
import { seed } from "../src/seed";
import { deliverySlots } from "@bit/shared/schedule";

const OTP = "135790";
const PW = "test-password-1";
let app: Express;
const texts: string[] = [];
let client: MongoClient;
let c: Collections;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  assert.notEqual(env.testDbName, env.dbName, "Test database must differ from the real one");
  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db, { staffPassword: PW });
  c = collections(conn.db);
  app = createApp(c, { jwtSecret: "test-secret", sms: { send: async phone => { texts.push(phone); return `session-${phone}`; }, verify: async (_session, code) => (code === OTP ? "ok" : "wrong") }, payments: "simulated", paymentDelayMs: 0 });
});
after(async () => { await client?.close(); });

async function studentLogin(phone: string) {
  await request(app).post("/api/auth/student/send-otp").send({ phone }).expect(204);
  const r = await request(app).post("/api/auth/student/verify").send({ phone, otp: OTP }).expect(200);
  return r.body as { user: { id: string; name: string; phone: string }; token: string };
}
const staffLogin = async (email: string) =>
  (await request(app).post("/api/auth/staff/login").send({ email, password: PW }).expect(200)).body.token as string;

/** A tiny valid-looking 3-page PDF. */
const pdf = (pages: number) => Buffer.from(`%PDF-1.4\n${Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj << /Type /Page /Parent 2 0 R >> endobj`).join("\n")}\n2 0 obj << /Type /Pages /Count ${pages} >> endobj\n%%EOF`, "latin1");

let aarav = "";   // seeded student u1 (Hostel 5, has a profile)
let fresh = "";   // brand-new student
const line = (productId: string, deptId: string, qty = 1) => ({ productId, deptId, qty, name: "x", price: 1 });
const addr = { hostel: "Hostel 5", room: "204" };

describe("student login and profile", () => {
  test("a code is texted to valid mobile numbers only; resends are throttled", async () => {
    const r = await request(app).post("/api/auth/student/send-otp").send({ phone: "12345" }).expect(400);
    assert.match(r.body.error, /10-digit mobile/);
    await request(app).post("/api/auth/student/send-otp").send({ phone: "+91 98765 43210" }).expect(204);
    assert.equal(texts.at(-1), "9876543210");
    await request(app).post("/api/auth/student/send-otp").send({ phone: "9876543210" }).expect(429);
  });

  test("a returning student (matched by their profile phone) gets their profile for 15 days; wrong codes fail", async () => {
    await request(app).post("/api/auth/student/verify").send({ phone: "9876543210", otp: "000000" }).expect(401);
    const r = await request(app).post("/api/auth/student/verify").send({ phone: "09876543210", otp: OTP }).expect(200);
    assert.equal(r.body.user.name, "Aarav Sharma");
    const { exp, iat } = JSON.parse(Buffer.from(r.body.token.split(".")[1], "base64url").toString());
    assert.equal(exp - iat, 15 * 24 * 3600);
    aarav = r.body.token;
    await request(app).post("/api/auth/student/verify").send({ phone: "9876543210", otp: OTP }).expect(401); // works once
  });

  test("one number gets at most 5 codes an hour", async () => {
    const phone = "9000011111";
    for (let i = 0; i < 5; i++) {
      await c.otps.deleteOne({ _id: `student:${phone}` }); // skip the 30-second wait
      await request(app).post("/api/auth/student/send-otp").send({ phone }).expect(204);
    }
    await c.otps.deleteOne({ _id: `student:${phone}` });
    const r = await request(app).post("/api/auth/student/send-otp").send({ phone }).expect(429);
    assert.match(r.body.error, /an hour/);
  });

  test("a new student starts with a blank profile and must complete it before ordering", async () => {
    const s = await studentLogin("9123456789");
    fresh = s.token;
    assert.equal(s.user.name, "");
    assert.equal(s.user.phone, "9123456789");
    const o = await request(app).post("/api/orders").set(auth(fresh)).send({ lines: [line("p7", "d3")], address: addr, paymentMode: "upi" }).expect(400);
    assert.match(o.body.error, /complete your profile/);
    const p = await request(app).patch("/api/me").set(auth(fresh))
      .send({ name: "New Student", rollNo: "BTECH/20001/25", hostel: "Hostel 2", room: "110", phone: "9000000000", codBlocked: true }).expect(200);
    assert.equal(p.body.name, "New Student");
    assert.equal(p.body.phone, "9123456789", "the login phone can't be changed");
    assert.equal(p.body.codBlocked, undefined);
    // Logging in again finds the same account.
    await c.otps.deleteOne({ _id: "student:9123456789" }); // skip the 30-second wait
    assert.equal((await studentLogin("9123456789")).user.id, s.user.id);
  });

  test("student tokens can't open staff areas", async () => {
    await request(app).get("/api/orders").set(auth(aarav)).expect(401);
    await request(app).get("/api/users").set(auth(aarav)).expect(401);
    await request(app).post("/api/products").set(auth(aarav)).send({}).expect(401);
  });
});

describe("placing orders", () => {
  let groupId = "";
  let ids: string[] = [];

  test("prices come from the server; one order per department", async () => {
    const pens = (await c.products.findOne({ _id: "p2" }))!.stock;
    const r = await request(app).post("/api/orders").set(auth(fresh)).send({
      lines: [{ ...line("p1", "d2", 2), price: 1 }, line("p2", "d2", 1), line("p7", "d3", 1)],
      address: { hostel: "Hostel 2", room: "110" }, paymentMode: "upi",
    }).expect(201);
    assert.equal(r.body.length, 2);
    const stationery = r.body.find((o: { departmentId: string }) => o.departmentId === "d2");
    assert.equal(stationery.subtotal, 6500 * 2 + 5000, "client price of 1 paisa is ignored");
    assert.equal(stationery.total, stationery.subtotal + 1000);
    assert.equal(stationery.status, "payment_pending");
    assert.match(stationery.orderNo, /^BB\d+$/);
    assert.notEqual(r.body[0].orderNo, r.body[1].orderNo);
    assert.equal((await c.products.findOne({ _id: "p2" }))!.stock, pens - 1, "stock is reserved");
    groupId = r.body[0].groupId;
    ids = r.body.map((o: { id: string }) => o.id);
  });

  test("simulated payment: failure keeps the order unpaid, success places it", async () => {
    const f = await request(app).post(`/api/payments/${groupId}/confirm`).set(auth(fresh)).send({ fail: true }).expect(200);
    assert.ok(f.body.every((o: { paymentStatus: string; status: string }) => o.paymentStatus === "failed" && o.status === "payment_pending"));
    await request(app).post(`/api/payments/${groupId}/confirm`).set(auth(aarav)).send({}).expect(404); // not theirs
    const ok = await request(app).post(`/api/payments/${groupId}/confirm`).set(auth(fresh)).send({}).expect(200);
    assert.ok(ok.body.every((o: { paymentStatus: string; status: string }) => o.paymentStatus === "paid" && o.status === "placed"));
  });

  test("students see only their own orders", async () => {
    const mine = await request(app).get("/api/me/orders").set(auth(fresh)).expect(200);
    assert.deepEqual(mine.body.map((o: { id: string }) => o.id).sort(), [...ids].sort());
    await request(app).get(`/api/orders/${ids[0]}`).set(auth(fresh)).expect(200);
    await request(app).get(`/api/orders/${ids[0]}`).set(auth(aarav)).expect(404);
    await request(app).get(`/api/orders/group/${groupId}`).set(auth(aarav)).expect(404);
    const g = await request(app).get(`/api/orders/group/${groupId}`).set(auth(fresh)).expect(200);
    assert.equal(g.body.length, 2);
  });

  test("cancel before preparing restocks and refunds; not after", async () => {
    const before = (await c.products.findOne({ _id: "p7" }))!.stock;
    const order = (await c.orders.findOne({ _id: { $in: ids }, departmentId: "d3" }))!;
    const r = await request(app).patch(`/api/orders/${order._id}/status`).set(auth(fresh)).send({ status: "cancelled" }).expect(200);
    assert.equal(r.body.status, "cancelled");
    assert.equal(r.body.paymentStatus, "refunded");
    assert.equal((await c.products.findOne({ _id: "p7" }))!.stock, before + 1);
    // The stationery order moves to preparing; now the student can't cancel or advance it.
    const other = ids.find(i => i !== order._id)!;
    await c.orders.updateOne({ _id: other }, { $set: { status: "preparing" } });
    const no = await request(app).patch(`/api/orders/${other}/status`).set(auth(fresh)).send({ status: "cancelled" }).expect(400);
    assert.match(no.body.error, /being prepared/);
    await request(app).patch(`/api/orders/${other}/status`).set(auth(fresh)).send({ status: "delivered" }).expect(403);
  });

  test("stock, closed departments and archived products are checked", async () => {
    const out = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p6", "d3")], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(out.body.error, /out of stock/);
    const many = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p16", "d2", 50)], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(many.body.error, /Only \d+ left/);
    const closed = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p9", "d4")], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(closed.body.error, /closed/);
    const bogus = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("nope", "d2")], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(bogus.body.error, /no longer available/);
  });

  test("two students racing for the last item: one wins, the loser's other items are released", async () => {
    const p1 = (await c.products.findOne({ _id: "p1" }))!.stock;
    await c.products.updateOne({ _id: "p13" }, { $set: { stock: 1 } });
    const body = { lines: [line("p1", "d2", 1), line("p13", "d2", 1)], address: addr, paymentMode: "upi" };
    const [a, b] = await Promise.all([
      request(app).post("/api/orders").set(auth(aarav)).send(body),
      request(app).post("/api/orders").set(auth(fresh)).send({ ...body, address: { hostel: "Hostel 2", room: "110" } }),
    ]);
    const wins = [a, b].filter(r => r.status === 201).length;
    assert.equal(wins, 1, "exactly one order gets the last geometry box");
    assert.equal((await c.products.findOne({ _id: "p13" }))!.stock, 0);
    assert.equal((await c.products.findOne({ _id: "p1" }))!.stock, p1 - 1, "the loser's notebook went back on the shelf");
  });

  test("cash on delivery: limit, blocked students, min order from settings", async () => {
    const big = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p3", "d2", 1)], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(big.body.error, /Cash on delivery is only for orders up to/);
    await c.settings.updateOne({ _id: "global" }, { $set: { minOrder: 100000 } });
    const min = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "upi" }).expect(400);
    assert.match(min.body.error, /Minimum order/);
    await c.settings.updateOne({ _id: "global" }, { $set: { minOrder: 0 } });
    await c.users.updateOne({ phone: "9876543210" }, { $set: { codBlocked: true } });
    const blocked = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(blocked.body.error, /not available on your account/);
    await c.users.updateOne({ phone: "9876543210" }, { $set: { codBlocked: false } });
    const ok = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(201);
    assert.equal(ok.body[0].status, "placed", "COD goes straight to the shop");
  });

  test("no orders while the store is switched off", async () => {
    await c.settings.updateOne({ _id: "global" }, { $set: { storeMode: "closed" } }, { upsert: true });
    const before = await c.orders.countDocuments();
    const r = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(r.body.error, /closed right now/);
    assert.equal(await c.orders.countDocuments(), before);
    await c.settings.updateOne({ _id: "global" }, { $set: { storeMode: "open" } });
  });

  test("without a payment gateway only cash on delivery is accepted", async () => {
    const codOnly = createApp(c, { jwtSecret: "test-secret", payments: "off" });
    const before = await c.orders.countDocuments();
    const r = await request(codOnly).post("/api/orders").set(auth(aarav)).send({ lines: [line("p8", "d3", 2)], address: addr, paymentMode: "upi" }).expect(400);
    assert.match(r.body.error, /cash on delivery/);
    assert.equal(await c.orders.countDocuments(), before);
    assert.equal((await request(codOnly).get("/api/settings").expect(200)).body.onlinePayments, false);
  });

  test("unpaid online orders expire after the payment window and release stock", async () => {
    const stock = (await c.products.findOne({ _id: "p8" }))!.stock;
    const r = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p8", "d3", 2)], address: addr, paymentMode: "upi" }).expect(201);
    assert.equal((await c.products.findOne({ _id: "p8" }))!.stock, stock - 2);
    assert.equal(await expireUnpaidOrders(c), 0, "not expired yet");
    assert.ok(await expireUnpaidOrders(c, Date.now() + PAYMENT_WINDOW_MS + 60_000) >= 1);
    assert.equal((await c.orders.findOne({ _id: r.body[0].id }))!.status, "cancelled");
    assert.equal((await c.products.findOne({ _id: "p8" }))!.stock, stock);
  });
});

describe("payment options, scheduled delivery, delivery time and feedback", () => {
  test("only UPI / online and cash on delivery are offered; cards go through the online checkout", async () => {
    const r = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p8", "d3", 1)], address: addr, paymentMode: "card" }).expect(400);
    assert.match(r.body.error, /UPI \/ online or cash on delivery/);
  });

  test("a student can schedule delivery for a slot; past or odd slots are refused", async () => {
    const slot = deliverySlots()[2];
    const ok = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod", scheduledFor: slot.start }).expect(201);
    assert.equal(ok.body[0].scheduledFor, slot.start);
    assert.equal(ok.body[0].slot, slot.label);
    for (const bad of [new Date(Date.now() - 3600_000).toISOString(), "2030-01-01T04:10:00.000Z", "tomorrow"]) {
      const r = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod", scheduledFor: bad }).expect(400);
      assert.match(r.body.error, /slot/);
    }
    // Accepting a scheduled order expects it at the end of its slot.
    const staff = await staffLogin("admin@bitbasket.in");
    const a = await request(app).patch(`/api/orders/${ok.body[0].id}/status`).set(auth(staff)).send({ status: "accepted" }).expect(200);
    assert.equal(a.body.etaAt, new Date(new Date(slot.start).getTime() + 30 * 60_000).toISOString());
  });

  test("accepting an order sets a delivery time that staff can change; students can't", async () => {
    const placed = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(201);
    const id = placed.body[0].id;
    const staff = await staffLogin("admin@bitbasket.in");
    const a = await request(app).patch(`/api/orders/${id}/status`).set(auth(staff)).send({ status: "accepted" }).expect(200);
    const mins = (new Date(a.body.etaAt).getTime() - Date.now()) / 60_000;
    assert.ok(mins > 0 && mins <= 21, `eta from the department's time, got ${mins}`);
    const e = await request(app).patch(`/api/orders/${id}/eta`).set(auth(staff)).send({ minutes: 45 }).expect(200);
    assert.ok(Math.abs((new Date(e.body.etaAt).getTime() - Date.now()) / 60_000 - 45) < 1);
    await request(app).patch(`/api/orders/${id}/eta`).set(auth(staff)).send({ minutes: 0 }).expect(400);
    await request(app).patch(`/api/orders/${id}/eta`).set(auth(aarav)).send({ minutes: 5 }).expect(401);
  });

  test("staff can take a delivery themselves", async () => {
    const placed = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(201);
    const id = placed.body[0].id;
    const staff = await staffLogin("pooja@bitbasket.in"); // department staff, not a rider
    await request(app).patch(`/api/orders/${id}/status`).set(auth(staff)).send({ status: "ready" }).expect(200);
    await request(app).post(`/api/orders/${id}/assign`).set(auth(staff)).send({ staffId: "s3" }).expect(400); // someone else who isn't a rider
    const me = await request(app).post(`/api/orders/${id}/assign`).set(auth(staff)).send({ staffId: "s4" }).expect(200);
    assert.equal(me.body.assignedTo, "s4");
    assert.equal(me.body.status, "out_for_delivery");
  });

  test("students rate a delivered order once and send general feedback; managers read it", async () => {
    const placed = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(201);
    const id = placed.body[0].id;
    const early = await request(app).post("/api/feedback").set(auth(aarav)).send({ orderId: id, rating: 5 }).expect(400);
    assert.match(early.body.error, /delivered/);
    const staff = await staffLogin("admin@bitbasket.in");
    await request(app).patch(`/api/orders/${id}/status`).set(auth(staff)).send({ status: "delivered" }).expect(200);
    await request(app).post("/api/feedback").set(auth(aarav)).send({ orderId: id }).expect(400); // stars needed
    await request(app).post("/api/feedback").set(auth(aarav)).send({ orderId: id, rating: 4, message: "Quick, thanks" }).expect(201);
    await request(app).post("/api/feedback").set(auth(aarav)).send({ orderId: id, rating: 1 }).expect(400);
    const o = await request(app).get(`/api/orders/${id}`).set(auth(aarav)).expect(200);
    assert.equal(o.body.feedback.rating, 4);
    await request(app).post("/api/feedback").set(auth(aarav)).send({ message: "" }).expect(400);
    await request(app).post("/api/feedback").set(auth(aarav)).send({ message: "Please stock more pens" }).expect(201);

    await request(app).get("/api/feedback").set(auth(aarav)).expect(401);
    await request(app).get("/api/feedback").set(auth(await staffLogin("ravi@bitbasket.in"))).expect(403);
    const list = await request(app).get("/api/feedback").set(auth(staff)).expect(200);
    assert.equal(list.body[0].message, "Please stock more pens");
    assert.equal(list.body[0].customer.name, "Aarav Sharma");
    assert.equal(list.body[1].orderNo, placed.body[0].orderNo);
  });
});

describe("print orders", () => {
  let fileId = "";
  let staffToken = "";

  test("upload a PDF: pages are counted on the server; non-PDFs are refused", async () => {
    const bad = await request(app).post("/api/print-files").set(auth(aarav)).set("Content-Type", "application/pdf").send(Buffer.from("hello")).expect(400);
    assert.match(bad.body.error, /PDF/);
    await request(app).post("/api/print-files").set("Content-Type", "application/pdf").send(pdf(3)).expect(401);
    const r = await request(app).post("/api/print-files").set(auth(aarav)).set("Content-Type", "application/pdf")
      .set("X-File-Name", encodeURIComponent("Lab Record ✓.pdf")).send(pdf(3)).expect(201);
    assert.equal(r.body.pages, 3);
    fileId = r.body.fileId;
  });

  test("print price is computed on the server; pages can't exceed the file", async () => {
    const opts = { color: "bw", sides: "single", copies: 2, binding: "spiral" };
    const body = (pages: number, id = fileId) => ({ lines: [{ productId: `print-x`, deptId: "d1", qty: 1, name: "x", price: 1, print: { fileName: "x.pdf", pages, fileId: id, ...opts } }], address: addr, paymentMode: "cod" });
    const tooMany = await request(app).post("/api/orders").set(auth(aarav)).send(body(9)).expect(400);
    assert.match(tooMany.body.error, /only has 3 pages/);
    await request(app).post("/api/orders").set(auth(fresh)).send(body(3)).expect(400); // someone else's file
    const r = await request(app).post("/api/orders").set(auth(aarav)).send(body(3)).expect(201);
    assert.equal(r.body[0].subtotal, (3 * 200) * 2 + 3000 * 2);
    assert.match(r.body[0].items[0].name, /Lab Record ✓\.pdf/);
    await request(app).post("/api/orders").set(auth(aarav)).send(body(3)).expect(400); // file already used
  });

  test("print staff can download the file; it's deleted once the order is delivered", async () => {
    staffToken = await staffLogin("ravi@bitbasket.in");
    const jobs = await request(app).get("/api/print-jobs").set(auth(staffToken)).expect(200);
    const job = jobs.body.find((j: { fileId?: string }) => j.fileId === fileId);
    assert.ok(job, "the new job is in the queue");
    const dl = await request(app).get(`/api/print-jobs/${job.id}/file`).set(auth(staffToken)).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = []; res.on("data", (d: Buffer) => chunks.push(d)); res.on("end", () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    assert.equal(dl.headers["content-type"], "application/pdf");
    assert.ok((dl.body as Buffer).toString("latin1").startsWith("%PDF"));
    await request(app).get(`/api/print-jobs/${job.id}/file`).set(auth(aarav)).expect(401);

    await request(app).patch(`/api/orders/${job.orderId}/status`).set(auth(staffToken)).send({ status: "delivered" }).expect(200);
    await request(app).get(`/api/print-jobs/${job.id}/file`).set(auth(staffToken)).expect(410);
  });
});

describe("lamination and passport photos", () => {
  const up = (body: Buffer, type: string, name: string) =>
    request(app).post("/api/print-files").set(auth(aarav)).set("Content-Type", type).set("X-File-Name", name).send(body);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
  const order = (print: Record<string, unknown>) => request(app).post("/api/orders").set(auth(aarav))
    .send({ lines: [{ productId: "print-x", deptId: "d1", qty: 1, name: "x", price: 1, print }], address: addr, paymentMode: "cod" });

  test("lamination is ₹20 per A4 sheet and can't be combined with binding", async () => {
    const fileId = (await up(pdf(3), "application/pdf", "cert.pdf").expect(201)).body.fileId;
    const base = { fileName: "cert.pdf", pages: 3, fileId, color: "bw", sides: "double", copies: 2, laminate: true };
    const bound = await order({ ...base, binding: "spiral" }).expect(400);
    assert.match(bound.body.error, /can't be bound/);
    const r = await order({ ...base, binding: "none" }).expect(201);
    // 3 pages 2-sided = 1 full sheet (₹3) + 1 single page (₹2) = ₹5 a copy.
    // 2 sheets × 2 copies = 4 sheets laminated.
    assert.equal(r.body[0].subtotal, 500 * 2 + 4 * 2000);
    assert.match(r.body[0].items[0].name, /Laminated/);
  });

  test("printing instructions are saved on the job for the print shop", async () => {
    const fileId = (await up(pdf(2), "application/pdf", "notes.pdf").expect(201)).body.fileId;
    const base = { fileName: "notes.pdf", pages: 2, fileId, color: "bw", sides: "single", copies: 1, binding: "none" };
    await order({ ...base, instructions: "x".repeat(301) }).expect(400);
    await order({ ...base, instructions: "  Only page 2, landscape  " }).expect(201);
    const job = await c.printJobs.findOne({ fileId } as never) as { instructions?: string } | null;
    assert.equal(job?.instructions, "Only page 2, landscape");
  });

  test("passport photos: a JPEG upload, ₹35 per set of 5", async () => {
    const notPhoto = await up(Buffer.from("%PDF-1.4 nope"), "image/jpeg", "me.jpg").expect(400);
    assert.match(notPhoto.body.error, /photo/);
    const photo = await up(jpeg, "image/jpeg", "me.jpg").expect(201);
    assert.equal(photo.body.pages, 1);
    const base = { fileName: "me.jpg", pages: 1, fileId: photo.body.fileId, color: "color", sides: "single", binding: "none" };
    // A photo can't be sent as a normal print job, and a PDF can't be passport photos.
    assert.match((await order({ ...base, copies: 2 }).expect(400)).body.error, /Upload a PDF/);
    const pdfId = (await up(pdf(1), "application/pdf", "x.pdf").expect(201)).body.fileId;
    assert.match((await order({ ...base, fileId: pdfId, copies: 2, passport: true }).expect(400)).body.error, /Upload a photo/);
    await order({ ...base, copies: 2, passport: true, laminate: true }).expect(400);

    const r = await order({ ...base, copies: 2, passport: true }).expect(201);
    assert.equal(r.body[0].subtotal, 2 * 3500);
    assert.match(r.body[0].items[0].name, /Passport photos · 2 sets \(10 pcs\)/);

    const staff = await staffLogin("ravi@bitbasket.in");
    const job = (await request(app).get("/api/print-jobs").set(auth(staff)).expect(200)).body.find((j: { fileId?: string }) => j.fileId === photo.body.fileId);
    assert.equal(job.options.passport, true);
    const dl = await request(app).get(`/api/print-jobs/${job.id}/file`).set(auth(staff)).expect(200);
    assert.equal(dl.headers["content-type"], "image/jpeg");
  });
});

describe("print file storage", () => {
  const upload = (token: string, body: Buffer, a = app) =>
    request(a).post("/api/print-files").set(auth(token)).set("Content-Type", "application/pdf").send(body);
  const binary = (res: request.Response, cb: (e: Error | null, b: Buffer) => void) => {
    const chunks: Buffer[] = []; res.on("data", (d: Buffer) => chunks.push(d)); res.on("end", () => cb(null, Buffer.concat(chunks)));
  };
  let managerToken = "";
  let printToken = "";

  before(async () => {
    printToken = await staffLogin("ravi@bitbasket.in");
    await c.printFiles.drop().catch(() => { /* empty */ });
    managerToken = await staffLogin("neha@bitbasket.in");
  });

  test("compressible PDFs are stored gzipped and download byte-for-byte the same", async () => {
    const big = Buffer.concat([pdf(4), Buffer.from("BT /F1 12 Tf (Hello hostel 5) Tj ET\n".repeat(20_000), "latin1")]);
    const { fileId } = (await upload(aarav, big).expect(201)).body;
    const doc = (await c.printFileDocs.findOne({ _id: new ObjectId(fileId) }))!;
    assert.equal(doc.metadata.encoding, "gzip");
    assert.equal(doc.metadata.size, big.length);
    assert.ok(doc.length < big.length / 5, "stored much smaller");

    const opts = { color: "bw", sides: "single", copies: 1, binding: "none" };
    await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [{ productId: "print-x", deptId: "d1", qty: 1, name: "x", price: 1, print: { fileName: "big.pdf", pages: 4, fileId, ...opts } }], address: addr, paymentMode: "cod" }).expect(201);
    const job = (await c.printJobs.findOne({ fileId }))!;
    const dl = await request(app).get(`/api/print-jobs/${job._id}/file`).set(auth(managerToken)).buffer(true).parse(binary).expect(200);
    assert.equal(Number(dl.headers["content-length"]), big.length);
    assert.ok((dl.body as Buffer).equals(big));
  });

  test("a student keeps only their newest few unordered uploads; old ones are swept", async () => {
    const ids: string[] = [];
    for (let i = 0; i <= MAX_UNORDERED_PER_STUDENT; i++) ids.push((await upload(fresh, pdf(1)).expect(201)).body.fileId);
    const left = await c.printFileDocs.find({ "metadata.jobId": { $exists: false } }).toArray();
    const mine = left.map(f => f._id.toString());
    assert.equal(mine.filter(id => ids.includes(id)).length, MAX_UNORDERED_PER_STUDENT);
    assert.ok(!mine.includes(ids[0]), "the oldest one went");

    assert.equal(await sweepUnorderedFiles(c), 0, "fresh uploads stay");
    assert.ok(await sweepUnorderedFiles(c, Date.now() + UNORDERED_TTL_MS + 1000) >= MAX_UNORDERED_PER_STUDENT);
    assert.equal(await c.printFileDocs.countDocuments({ "metadata.jobId": { $exists: false } }), 0);
    assert.ok(await c.printFileDocs.countDocuments({ "metadata.jobId": { $exists: true } }) >= 1, "ordered files are kept");
  });

  test("uploads pause when the database is nearly full", async () => {
    const tiny = createApp(c, { jwtSecret: "test-secret", otpDevCode: OTP, storageLimitMb: 0.001 });
    const r = await upload(aarav, pdf(1), tiny).expect(507);
    assert.match(r.body.error, /storage is nearly full/);
  });

  test("managers see storage and free up files no longer needed", async () => {
    await upload(aarav, pdf(2)).expect(201); // never ordered: the admin can clear it any time
    const jobId = (await c.printJobs.findOne({}, { sort: { createdAt: -1 } }))!._id;
    await request(app).get("/api/storage").set(auth(printToken)).expect(403); // department staff can't;

    let rep = (await request(app).get("/api/storage").set(auth(managerToken)).expect(200)).body;
    assert.ok(rep.usedBytes > 0);
    assert.equal(rep.printFiles.groups.queued.count, 1);
    assert.equal(rep.printFiles.groups.unordered.count, 1);
    assert.equal(rep.removable.count, 1, "only the unordered upload; the queued job is kept");

    await c.printJobs.updateOne({ _id: jobId }, { $set: { status: "printed" } });
    rep = (await request(app).get("/api/storage").set(auth(managerToken)).expect(200)).body;
    assert.equal(rep.removable.count, 2);

    const done = (await request(app).post("/api/storage/cleanup").set(auth(managerToken)).expect(200)).body;
    assert.equal(done.deleted, 2);
    assert.ok(done.freedBytes > 0);
    await request(app).get(`/api/print-jobs/${jobId}/file`).set(auth(managerToken)).expect(410);
    assert.equal(await c.printFileDocs.countDocuments({}), 0);
    assert.ok(await c.auditLog.findOne({ action: "storage.cleanup" }));
  });
});
