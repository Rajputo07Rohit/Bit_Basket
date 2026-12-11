/** Cashfree payments, with a fake gateway. Run: pnpm --filter backend test */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import type { Express } from "express";
import type { MongoClient } from "mongodb";
import request from "supertest";
import { createApp } from "../src/app";
import { createCashfree, type Gateway, type GatewayOrder } from "../src/cashfree";
import { collections, connect, type Collections } from "../src/db";
import { env } from "../src/env";
import { expireUnpaidOrders, PAYMENT_WINDOW_MS } from "../src/orders";
import { sweepPayments } from "../src/payments";
import { seed } from "../src/seed";

const SECRET = "cfsk_ma_test_x";
const real = createCashfree({ appId: "id", secretKey: SECRET, siteUrl: "https://example.com" });
const remote = new Map<string, GatewayOrder>();
let refunds: { orderId: string; refundId: string; amount: number }[] = [];
let down = false;
const attempts = new Map<string, "success" | "pending" | "failed">();
let creates = 0;
const gateway: Gateway = {
  mode: "sandbox", verifyWebhook: real.verifyWebhook,
  async createOrder(o) { if (down) throw new Error("down"); creates++; const g: GatewayOrder = { status: "ACTIVE", amount: o.amount, sessionId: `s-${o.id}` }; remote.set(o.id, g); return g; },
  async getOrder(id) { if (down) throw new Error("down"); return remote.get(id); },
  async lastAttempt(id) { return attempts.get(id); },
  async refund(orderId, refundId, amount) { if (down) throw new Error("down"); refunds.push({ orderId, refundId, amount }); return "accepted"; },
};

let client: MongoClient, c: Collections, app: Express, token = "", stranger = "", manager = "";
const PW = "test-password-1";
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  assert.notEqual(env.testDbName, env.dbName, "Test database must differ from the real one");
  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db, { staffPassword: PW });
  c = collections(conn.db);
  app = createApp(c, { jwtSecret: "test-secret", otpDevCode: "135790", payments: "cashfree", gateway });
  const login = async (phone: string) => {
    await request(app).post("/api/auth/student/send-otp").send({ phone }).expect(204);
    return (await request(app).post("/api/auth/student/verify").send({ phone, otp: "135790" }).expect(200)).body.token as string;
  };
  token = await login("9876543210");
  stranger = await login("9123456789");
  const boss = (await c.staff.findOne({ role: "manager" }))!;
  manager = (await request(app).post("/api/auth/staff/login").send({ email: boss.email, password: PW }).expect(200)).body.token;
  // Every department open, whatever an earlier test file did.
  await c.departments.updateMany({}, { $set: { isOpen: true } });
});
after(async () => { await client?.close(); });
beforeEach(() => { down = false; refunds = []; });

async function checkout() {
  const lines = [["p7", "d3"], ["p1", "d2"]].map(([productId, deptId]) => ({ productId, deptId, qty: 1, name: "x", price: 1 }));
  const r = await request(app).post("/api/orders").set(auth(token)).send({ lines, address: { hostel: "Hostel 5", room: "204" }, paymentMode: "upi" }).expect(201);
  const orders = r.body as { id: string; groupId: string; total: number }[];
  assert.equal(orders.length, 2);
  return { orders, id: orders[0].groupId, total: orders.reduce((t, o) => t + o.total, 0) };
}
const start = (id: string, t = token) => request(app).post(`/api/payments/${id}/start`).set(auth(t));
const confirm = (id: string) => request(app).post(`/api/payments/${id}/confirm`).set(auth(token)).send({});
const states = async (id: string) => (await c.orders.find({ groupId: id }).sort({ orderNo: 1 }).toArray()).map(o => `${o.status}/${o.paymentStatus}`);
const payAt = (id: string) => { remote.get(id)!.status = "PAID"; };
const webhook = (id: string, secret = SECRET) => {
  const body = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: id } } });
  const ts = String(Date.now());
  return request(app).post("/api/payments/cashfree/webhook").set("Content-Type", "application/json").set("x-webhook-timestamp", ts)
    .set("x-webhook-signature", createHmac("sha256", secret).update(ts + body).digest("base64")).send(body);
};

describe("cashfree payments", () => {
  test("settings say online payment is on", async () => {
    assert.equal((await request(app).get("/api/settings").expect(200)).body.onlinePayments, true);
  });

  test("one payment for the whole checkout; the browser can't claim it's paid", async () => {
    const { id, total } = await checkout();
    await start(id, stranger).expect(404);
    const s = (await start(id).expect(200)).body;
    assert.deepEqual(s, { kind: "cashfree", mode: "sandbox", sessionId: `s-${id}` });
    assert.equal(remote.get(id)!.amount, total);
    const n = creates;
    await start(id).expect(200);
    assert.equal(creates, n, "a second try reuses the same payment");
    await confirm(id).expect(200);
    assert.deepEqual(await states(id), ["payment_pending/pending", "payment_pending/pending"]);
    payAt(id);
    const r = await confirm(id).expect(200);
    assert.ok(r.body.every((o: { status: string; paymentStatus: string }) => o.status === "placed" && o.paymentStatus === "paid"));
    assert.equal((await start(id).expect(200)).body.kind, "none");
    assert.deepEqual(refunds, []);
  });

  test("webhook: forged or premature ones change nothing, a real one places the order", async () => {
    const { id } = await checkout();
    await start(id).expect(200);
    await webhook(id, "wrong").expect(401);
    await webhook(id).expect(200);
    assert.deepEqual(await states(id), ["payment_pending/pending", "payment_pending/pending"]);
    payAt(id);
    await webhook(id).expect(200);
    await webhook(id).expect(200);
    assert.deepEqual(await states(id), ["placed/paid", "placed/paid"]);
    assert.equal((await c.orders.findOne({ groupId: id }))!.statusHistory.filter(h => h.status === "placed").length, 1);
    await webhook("unknown").expect(200);
  });

  test("a failed or abandoned try shows as failed; a new try clears it; paying still works", async () => {
    const { id } = await checkout();
    await start(id).expect(200);
    attempts.set(id, "failed");
    await confirm(id).expect(200);
    assert.deepEqual(await states(id), ["payment_pending/failed", "payment_pending/failed"]);
    attempts.set(id, "pending");
    await confirm(id).expect(200);
    assert.deepEqual(await states(id), ["payment_pending/pending", "payment_pending/pending"]);
    attempts.set(id, "failed");
    await confirm(id).expect(200);
    payAt(id);
    await confirm(id).expect(200);
    assert.deepEqual(await states(id), ["placed/paid", "placed/paid"]);
  });

  test("a wrong amount is never accepted", async () => {
    const { id } = await checkout();
    await start(id).expect(200);
    Object.assign(remote.get(id)!, { status: "PAID", amount: 100 });
    await confirm(id).expect(409);
    assert.deepEqual(await states(id), ["payment_pending/pending", "payment_pending/pending"]);
    await c.orders.deleteMany({ groupId: id });
  });

  test("cancelling a paid order refunds only that order; manager refunds work too", async () => {
    const { id, orders } = await checkout();
    await start(id).expect(200);
    payAt(id);
    await confirm(id).expect(200);
    await request(app).patch(`/api/orders/${orders[0].id}/status`).set(auth(token)).send({ status: "cancelled" }).expect(200);
    const r = await request(app).post(`/api/orders/${orders[1].id}/refund`).set(auth(manager)).expect(200);
    assert.equal(r.body.refund, "sent");
    assert.deepEqual(refunds, orders.map(o => ({ orderId: id, refundId: o.id, amount: o.total })));
    await request(app).post(`/api/orders/${orders[1].id}/refund`).set(auth(manager)).expect(400);
  });

  test("a refund Cashfree couldn't take is retried", async () => {
    const { id, orders } = await checkout();
    await start(id).expect(200);
    payAt(id);
    await confirm(id).expect(200);
    down = true;
    await request(app).patch(`/api/orders/${orders[0].id}/status`).set(auth(token)).send({ status: "cancelled" }).expect(200);
    assert.equal((await c.orders.findOne({ _id: orders[0].id }))!.refund, "pending");
    down = false;
    await sweepPayments(c, gateway);
    assert.equal((await c.orders.findOne({ _id: orders[0].id }))!.refund, "sent");
    assert.equal(refunds.length, 1);
  });

  test("an order cancelled before paying isn't charged, or is refunded if it was already in the payment", async () => {
    const a = await checkout();
    const cancel = (oid: string) => request(app).patch(`/api/orders/${oid}/status`).set(auth(token)).send({ status: "cancelled" }).expect(200);
    down = true;
    await start(a.id).expect(502); // marked, but Cashfree never got it
    down = false;
    await cancel(a.orders[0].id);
    await start(a.id).expect(200);
    assert.equal(remote.get(a.id)!.amount, a.orders[1].total);
    payAt(a.id);
    await confirm(a.id).expect(200);
    assert.deepEqual(refunds, []);

    const b = await checkout();
    await start(b.id).expect(200);
    await cancel(b.orders[0].id);
    payAt(b.id);
    await sweepPayments(c, gateway); // even if the webhook never came
    assert.deepEqual(refunds, [{ orderId: b.id, refundId: b.orders[0].id, amount: b.orders[0].total }]);
    assert.deepEqual(await states(b.id), ["cancelled/refunded", "placed/paid"]);
  });

  test("expiry waits for Cashfree, and keeps an order paid at the last minute", async () => {
    const late = Date.now() + PAYMENT_WINDOW_MS + 60_000;
    const { id } = await checkout();
    await start(id).expect(200);
    await expireUnpaidOrders(c, late, gateway);
    assert.deepEqual(await states(id), ["payment_pending/pending", "payment_pending/pending"]);
    payAt(id);
    await expireUnpaidOrders(c, late, gateway);
    assert.deepEqual(await states(id), ["placed/paid", "placed/paid"]);

    const b = await checkout();
    await start(b.id).expect(200);
    remote.get(b.id)!.status = "EXPIRED";
    await expireUnpaidOrders(c, late, gateway);
    assert.deepEqual(await states(b.id), ["cancelled/pending", "cancelled/pending"]);
    assert.equal((await start(b.id).expect(200)).body.kind, "none");
  });
});
