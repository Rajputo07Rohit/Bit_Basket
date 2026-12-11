/**
 * Online payments through Cashfree. All orders of one checkout (a groupId) are paid together as
 * one Cashfree order with the same id. Whether it was paid is always asked of Cashfree directly;
 * neither the browser nor the webhook's contents are trusted.
 */
import type { Order, PaymentSession } from "@bit/shared/types";
import type { Gateway, GatewayOrder } from "./cashfree";
import { out, type Collections } from "./db";
import { badRequest, HttpError, nowIso } from "./http";

/** Unpaid online orders are cancelled (and their stock released) after this long. */
export const PAYMENT_WINDOW_MS = 30 * 60_000;
/** Cashfree wants some time between creating an order and its expiry. */
const MIN_EXPIRY_MS = 16 * 60_000;

const UNPAID = { $in: ["pending" as const, "failed" as const] };
const unavailable = (e: unknown) => {
  console.error("payment gateway:", e);
  return new HttpError(502, "Couldn't reach the payment service. Please try again.");
};

/** Opens (or reopens) the payment for a checkout. */
export async function startPayment(c: Collections, gateway: Gateway, userId: string, groupId: string): Promise<PaymentSession> {
  const all = await c.orders.find({ groupId, userId }).toArray();
  if (!all.length) throw new HttpError(404, "Payment not found");
  const due = all.filter(o => o.status === "payment_pending");
  if (!due.length) return { kind: "none" };

  try {
    let go: GatewayOrder | undefined;
    if (due.some(o => o.gatewayOrderId)) {
      go = await gateway.getOrder(groupId);
      if (go?.status === "PAID") { await settle(c, gateway, groupId, go); return { kind: "none" }; }
    }
    if (!go) {
      const closes = Math.min(...due.map(o => Date.parse(o.createdAt))) + PAYMENT_WINDOW_MS;
      if (closes <= Date.now()) throw badRequest("The time to pay for this order is over. Please order again.");
      const user = await c.users.findOne({ _id: userId });
      if (!user) throw new HttpError(401, "Please log in again");
      // Marks exactly the orders this payment is for; anything already cancelled isn't part of it.
      await c.orders.updateMany({ groupId, status: { $ne: "payment_pending" } }, { $unset: { gatewayOrderId: "" } });
      await c.orders.updateMany({ groupId, status: "payment_pending" }, { $set: { gatewayOrderId: groupId } });
      const included = await c.orders.find({ gatewayOrderId: groupId }).toArray();
      if (!included.length) return { kind: "none" };
      go = await gateway.createOrder({
        id: groupId, amount: included.reduce((t, o) => t + o.total, 0),
        expiresAt: new Date(Math.max(closes, Date.now() + MIN_EXPIRY_MS)),
        customer: { id: userId, phone: user.phone, name: user.name },
      });
    }
    if (go.status !== "ACTIVE") throw badRequest("The time to pay for this order is over. Please order again.");
    return { kind: "cashfree", mode: gateway.mode, sessionId: go.sessionId };
  } catch (e) {
    throw e instanceof HttpError ? e : unavailable(e);
  }
}

/** Asks Cashfree whether a checkout was paid and records it. Returns Cashfree's status. */
export async function syncPayment(c: Collections, gateway: Gateway, groupId: string) {
  const go = await gateway.getOrder(groupId).catch(e => { throw unavailable(e); });
  if (go?.status === "PAID") await settle(c, gateway, groupId, go);
  else if (go?.status === "ACTIVE") {
    // Shows "Payment failed" when the last try failed or was abandoned, and clears it on a new try.
    const last = await gateway.lastAttempt(groupId).catch(() => undefined);
    if (last === "failed" || last === "pending") {
      await c.orders.updateMany(
        { gatewayOrderId: groupId, status: "payment_pending", paymentStatus: last === "failed" ? "pending" : "failed" },
        { $set: { paymentStatus: last === "failed" ? "failed" : "pending" } },
      );
    }
  }
  return go?.status;
}

async function settle(c: Collections, gateway: Gateway, groupId: string, go: GatewayOrder) {
  const orders = await c.orders.find({ gatewayOrderId: groupId }).toArray();
  const due = orders.reduce((t, o) => t + o.total, 0);
  if (go.amount !== due) {
    console.error(`Payment ${groupId}: Cashfree took ${go.amount} paise but the orders add up to ${due}. Check it by hand.`);
    throw new HttpError(409, "This payment needs checking. Please contact us.");
  }
  for (const o of orders) {
    const paid = await c.orders.updateOne(
      { _id: o._id, paymentStatus: UNPAID, status: "payment_pending" },
      { $set: { paymentStatus: "paid", status: "placed" }, $push: { statusHistory: { status: "placed", at: nowIso() } } },
    );
    if (paid.modifiedCount) continue;
    // Paid after it was cancelled (by the student, or because time ran out): the money goes back.
    const late = await c.orders.updateOne(
      { _id: o._id, paymentStatus: UNPAID, status: "cancelled" },
      { $set: { paymentStatus: "refunded", refund: "pending" } },
    );
    if (late.modifiedCount) await sendRefund(c, gateway, o._id);
  }
}

/** Sends an order's money back. If Cashfree can't be reached it stays "pending" and is retried later. */
export async function sendRefund(c: Collections, gateway: Gateway | undefined, orderId: string) {
  const o = await c.orders.findOne({ _id: orderId, refund: "pending" });
  if (!o?.gatewayOrderId || !gateway) return;
  try {
    const res = await gateway.refund(o.gatewayOrderId, orderId, o.total);
    if (res === "rejected") console.error(`Refund for ${o.orderNo} was rejected by Cashfree. Refund it from the Cashfree dashboard.`);
    await c.orders.updateOne({ _id: orderId }, { $set: { refund: res === "accepted" ? "sent" : "failed" } });
  } catch (e) { console.error(`Refund for ${o.orderNo} will be retried:`, e); }
}

/** Retries unsent refunds, and catches payments that landed after their order was cancelled. */
export async function sweepPayments(c: Collections, gateway: Gateway, now = Date.now()) {
  for (const o of await c.orders.find({ refund: "pending" }, { projection: { _id: 1 } }).toArray()) await sendRefund(c, gateway, o._id);
  const groups = await c.orders.distinct("gatewayOrderId", {
    status: "cancelled", paymentStatus: UNPAID, createdAt: { $gt: new Date(now - 24 * 3600_000).toISOString() },
  });
  for (const g of groups) if (g) await syncPayment(c, gateway, g).catch(e => console.error(`payment ${g}:`, e));
}

export const groupOrders = async (c: Collections, userId: string, groupId: string) =>
  (await c.orders.find({ groupId, userId }).sort({ orderNo: 1 }).toArray()).map(o => out(o) as Order);
