/**
 * Cashfree Payments (https://www.cashfree.com/docs). Amounts are in paise here and in rupees on
 * the wire. The secret key never leaves the server; the browser only gets a payment session id.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface GatewayOrder {
  status: "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED";
  /** Paise. */
  amount: number;
  sessionId: string;
}
export interface NewGatewayOrder {
  id: string; amount: number; expiresAt: Date;
  customer: { id: string; phone: string; name?: string };
}
export interface Gateway {
  mode: "production" | "sandbox";
  createOrder: (o: NewGatewayOrder) => Promise<GatewayOrder>;
  /** undefined when Cashfree has no such order. */
  getOrder: (id: string) => Promise<GatewayOrder | undefined>;
  /** How the newest payment attempt on an order went. undefined = nobody has tried to pay yet. */
  lastAttempt: (orderId: string) => Promise<"success" | "pending" | "failed" | undefined>;
  /** Safe to repeat: the same refundId never refunds twice. "rejected" needs a person to look at it. */
  refund: (orderId: string, refundId: string, amount: number) => Promise<"accepted" | "rejected">;
  verifyWebhook: (rawBody: Buffer | string, timestamp: string, signature: string) => boolean;
}

export interface CashfreeConfig {
  appId: string; secretKey: string;
  /** Where the shop lives, e.g. https://getbitbasket.com. Students come back here after paying. */
  siteUrl: string;
  /** This server's own https address; Cashfree reports payments there. */
  apiUrl?: string;
}

class CashfreeError extends Error {
  constructor(public status: number, message: string) { super(`Cashfree ${status}: ${message}`); }
}

export function createCashfree({ appId, secretKey, siteUrl, apiUrl }: CashfreeConfig): Gateway {
  const mode = secretKey.includes("_test_") ? "sandbox" : "production";
  const base = mode === "sandbox" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";

  const call = async <T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> => {
    const res = await fetch(base + path, {
      method,
      headers: {
        "x-client-id": appId, "x-client-secret": secretKey, "x-api-version": "2023-08-01",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => null) as (T & { message?: string }) | null;
    if (!res.ok || !data) throw new CashfreeError(res.status, data?.message ?? "unexpected answer");
    return data;
  };

  type RawOrder = { order_status: GatewayOrder["status"]; order_amount: number; payment_session_id: string };
  const order = (o: RawOrder): GatewayOrder => ({ status: o.order_status, amount: Math.round(o.order_amount * 100), sessionId: o.payment_session_id });
  const missing = (e: unknown) => { if (e instanceof CashfreeError && e.status === 404) return undefined; throw e; };
  const getOrder = (id: string) => call<RawOrder>("GET", `/orders/${encodeURIComponent(id)}`).then(order, missing);

  return {
    mode,
    getOrder,
    async createOrder({ id, amount, expiresAt, customer }) {
      const name = customer.name?.trim().slice(0, 100);
      try {
        return order(await call<RawOrder>("POST", "/orders", {
          order_id: id, order_amount: amount / 100, order_currency: "INR", order_expiry_time: expiresAt.toISOString(),
          customer_details: { customer_id: customer.id, customer_phone: customer.phone, ...(name && name.length >= 3 && { customer_name: name }) },
          order_meta: {
            return_url: `${siteUrl}/payment/${id}?from=cashfree`,
            ...(apiUrl && { notify_url: `${apiUrl}/api/payments/cashfree/webhook` }),
          },
        }));
      } catch (e) {
        // A double tap may have created it a moment ago.
        const existing = e instanceof CashfreeError && e.status === 409 ? await getOrder(id) : undefined;
        if (existing) return existing;
        throw e;
      }
    },
    async lastAttempt(orderId) {
      type RawPayment = { payment_status: string; payment_time?: string };
      const list = await call<RawPayment[]>("GET", `/orders/${encodeURIComponent(orderId)}/payments`).catch(missing) ?? [];
      const last = [...list].sort((a, b) => Date.parse(b.payment_time ?? "") - Date.parse(a.payment_time ?? ""))[0];
      if (!last) return undefined;
      if (last.payment_status === "SUCCESS") return "success";
      return ["FAILED", "USER_DROPPED", "CANCELLED", "VOID"].includes(last.payment_status) ? "failed" : "pending";
    },
    async refund(orderId, refundId, amount) {
      type RawRefund = { refund_status: string };
      const path = `/orders/${encodeURIComponent(orderId)}/refunds`;
      // Looked up first, so a retry after a lost answer finds the earlier refund.
      const r = await call<RawRefund>("GET", `${path}/${encodeURIComponent(refundId)}`).catch(missing)
        ?? await call<RawRefund>("POST", path, { refund_id: refundId, refund_amount: amount / 100, refund_note: "Order cancelled or refunded" });
      return ["CANCELLED", "REJECTED", "FAILED"].includes(r.refund_status) ? "rejected" : "accepted";
    },
    verifyWebhook(rawBody, timestamp, signature) {
      const expected = createHmac("sha256", secretKey).update(timestamp).update(rawBody).digest();
      const got = Buffer.from(signature, "base64");
      return got.length === expected.length && timingSafeEqual(got, expected);
    },
  };
}
