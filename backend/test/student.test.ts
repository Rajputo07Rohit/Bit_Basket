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

const OTP = "135790";
let app: Express;
let openApp: Express; // STUDENT_EMAIL_DOMAIN not set: any email is a student
let client: MongoClient;
let c: Collections;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  assert.notEqual(env.testDbName, env.dbName, "Test database must differ from the real one");
  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db);
  c = collections(conn.db);
  // These tests run with the college-only rule switched on (STUDENT_EMAIL_DOMAIN).
  app = createApp(c, { jwtSecret: "test-secret", otpDevCode: OTP, sendOtp: () => {}, payments: "simulated", paymentDelayMs: 0, studentEmailDomain: "@bitmesra.ac.in" });
  openApp = createApp(c, { jwtSecret: "test-secret", otpDevCode: OTP, sendOtp: () => {}, payments: "simulated", paymentDelayMs: 0 });
});
after(async () => { await client?.close(); });

async function studentLogin(email: string) {
  await request(app).post("/api/auth/student/send-otp").send({ email }).expect(204);
  const r = await request(app).post("/api/auth/student/verify").send({ email, otp: OTP }).expect(200);
  return r.body as { user: { id: string; name: string }; token: string };
}

/** A tiny valid-looking 3-page PDF. */
const pdf = (pages: number) => Buffer.from(`%PDF-1.4\n${Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj << /Type /Page /Parent 2 0 R >> endobj`).join("\n")}\n2 0 obj << /Type /Pages /Count ${pages} >> endobj\n%%EOF`, "latin1");

let aarav = "";   // seeded student u1 (Hostel 5, has a profile)
let fresh = "";   // brand-new student
const line = (productId: string, deptId: string, qty = 1) => ({ productId, deptId, qty, name: "x", price: 1 });
const addr = { hostel: "Hostel 5", room: "204" };

describe("student login and profile", () => {
  test("only BIT emails get a code; resends are throttled", async () => {
    const r = await request(app).post("/api/auth/student/send-otp").send({ email: "someone@gmail.com" }).expect(400);
    assert.match(r.body.error, /@bitmesra\.ac\.in/);
    await request(app).post("/api/auth/student/send-otp").send({ email: "21bcs1234@bitmesra.ac.in" }).expect(204);
    await request(app).post("/api/auth/student/send-otp").send({ email: "21bcs1234@bitmesra.ac.in" }).expect(429);
  });

  test("a returning student gets their profile; wrong codes fail", async () => {
    await request(app).post("/api/auth/student/verify").send({ email: "21bcs1234@bitmesra.ac.in", otp: "000000" }).expect(401);
    const r = await request(app).post("/api/auth/student/verify").send({ email: "21BCS1234@bitmesra.ac.in", otp: OTP }).expect(200);
    assert.equal(r.body.user.name, "Aarav Sharma");
    aarav = r.body.token;
  });

  test("a new student starts with a blank profile and must complete it before ordering", async () => {
    const s = await studentLogin("25new0001@bitmesra.ac.in");
    fresh = s.token;
    assert.equal(s.user.name, "");
    const o = await request(app).post("/api/orders").set(auth(fresh)).send({ lines: [line("p7", "d3")], address: addr, paymentMode: "upi" }).expect(400);
    assert.match(o.body.error, /complete your profile/);
    const bad = await request(app).patch("/api/me").set(auth(fresh)).send({ phone: "12345" }).expect(400);
    assert.match(bad.body.error, /mobile/);
    const p = await request(app).patch("/api/me").set(auth(fresh))
      .send({ name: "New Student", rollNo: "BTECH/20001/25", hostel: "Hostel 2", room: "110", phone: "9123456789", email: "hacker@x.com", codBlocked: false }).expect(200);
    assert.equal(p.body.name, "New Student");
    assert.equal(p.body.email, "25new0001@bitmesra.ac.in", "email can't be changed");
  });

  test("identify sends staff to the admin login and students to the shop", async () => {
    assert.deepEqual((await request(app).post("/api/auth/identify").send({ email: "Neha@BitBasket.in" }).expect(200)).body, { kind: "staff" });
    assert.deepEqual((await request(app).post("/api/auth/identify").send({ email: "22bme0001@bitmesra.ac.in" }).expect(200)).body, { kind: "student" });
    await request(app).post("/api/auth/identify").send({ email: "someone@gmail.com" }).expect(400);
  });

  test("with no STUDENT_EMAIL_DOMAIN, any email logs in as a student (staff still go to admin)", async () => {
    assert.deepEqual((await request(openApp).post("/api/auth/identify").send({ email: "Someone.Else@gmail.com" }).expect(200)).body, { kind: "student" });
    assert.deepEqual((await request(openApp).post("/api/auth/identify").send({ email: "neha@bitbasket.in" }).expect(200)).body, { kind: "staff" });
    await request(openApp).post("/api/auth/student/send-otp").send({ email: "someone.else@gmail.com" }).expect(204);
    const r = await request(openApp).post("/api/auth/student/verify").send({ email: "someone.else@gmail.com", otp: OTP }).expect(200);
    assert.equal(r.body.user.email, "someone.else@gmail.com");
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
    await c.users.updateOne({ email: "21bcs1234@bitmesra.ac.in" }, { $set: { codBlocked: true } });
    const blocked = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(400);
    assert.match(blocked.body.error, /not available on your account/);
    await c.users.updateOne({ email: "21bcs1234@bitmesra.ac.in" }, { $set: { codBlocked: false } });
    const ok = await request(app).post("/api/orders").set(auth(aarav)).send({ lines: [line("p7", "d3", 1)], address: addr, paymentMode: "cod" }).expect(201);
    assert.equal(ok.body[0].status, "placed", "COD goes straight to the shop");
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
    await request(app).post("/api/auth/staff/send-otp").send({ email: "ravi@bitbasket.in" }).expect(204);
    staffToken = (await request(app).post("/api/auth/staff/verify").send({ email: "ravi@bitbasket.in", otp: OTP }).expect(200)).body.token;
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

describe("print file storage", () => {
  const upload = (token: string, body: Buffer, a = app) =>
    request(a).post("/api/print-files").set(auth(token)).set("Content-Type", "application/pdf").send(body);
  const binary = (res: request.Response, cb: (e: Error | null, b: Buffer) => void) => {
    const chunks: Buffer[] = []; res.on("data", (d: Buffer) => chunks.push(d)); res.on("end", () => cb(null, Buffer.concat(chunks)));
  };
  let managerToken = "";
  let printToken = "";

  before(async () => {
    await c.otps.deleteOne({ _id: "staff:ravi@bitbasket.in" });
    await request(app).post("/api/auth/staff/send-otp").send({ email: "ravi@bitbasket.in" }).expect(204);
    printToken = (await request(app).post("/api/auth/staff/verify").send({ email: "ravi@bitbasket.in", otp: OTP }).expect(200)).body.token;
    await c.printFiles.drop().catch(() => { /* empty */ });
    await c.otps.deleteOne({ _id: "staff:neha@bitbasket.in" });
    await request(app).post("/api/auth/staff/send-otp").send({ email: "neha@bitbasket.in" }).expect(204);
    managerToken = (await request(app).post("/api/auth/staff/verify").send({ email: "neha@bitbasket.in", otp: OTP }).expect(200)).body.token;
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
    const tiny = createApp(c, { jwtSecret: "test-secret", otpDevCode: OTP, sendOtp: () => {}, storageLimitMb: 0.001 });
    const r = await upload(aarav, pdf(1), tiny).expect(507);
    assert.match(r.body.error, /storage is nearly full/);
  });

  test("managers see storage and free up files no longer needed", async () => {
    await upload(aarav, pdf(2)).expect(201); // in a cart right now: kept
    const jobId = (await c.printJobs.findOne({}, { sort: { createdAt: -1 } }))!._id;
    await request(app).get("/api/storage").set(auth(printToken)).expect(403); // department staff can't;

    let rep = (await request(app).get("/api/storage").set(auth(managerToken)).expect(200)).body;
    assert.ok(rep.usedBytes > 0);
    assert.equal(rep.printFiles.groups.queued.count, 1);
    assert.equal(rep.printFiles.groups.unordered.count, 1);
    assert.equal(rep.removable.count, 0);

    await c.printJobs.updateOne({ _id: jobId }, { $set: { status: "printed" } });
    rep = (await request(app).get("/api/storage").set(auth(managerToken)).expect(200)).body;
    assert.equal(rep.removable.count, 1);

    const done = (await request(app).post("/api/storage/cleanup").set(auth(managerToken)).expect(200)).body;
    assert.equal(done.deleted, 1);
    assert.ok(done.freedBytes > 0);
    await request(app).get(`/api/print-jobs/${jobId}/file`).set(auth(managerToken)).expect(410);
    assert.equal(await c.printFileDocs.countDocuments({}), 1, "the cart upload is still there");
    assert.ok(await c.auditLog.findOne({ action: "storage.cleanup" }));
  });
});
