import type { OrderStatus } from "./types";

export const DELIVERY_FEE = 1000; // paise
export const MIN_ORDER = 0;
export const COD_LIMIT = 50000; // paise
export const STUDENT_EMAIL_DOMAIN = "@bitmesra.ac.in";
export const DEMO_OTP = "123456";

export const HOSTELS = [
  "Hostel 1", "Hostel 2", "Hostel 3", "Hostel 4", "Hostel 5", "Hostel 6",
  "Hostel 7", "Hostel 8", "Hostel 9", "Hostel 10", "Hostel 11", "Hostel 12",
  "Girls Hostel 1", "Girls Hostel 2", "Girls Hostel 3",
] as const;

/** Delivery slots, 30 min each, as "HH:MM–HH:MM" (24h). */
export const SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let m = 9 * 60; m < 23 * 60; m += 30) {
    const f = (x: number) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
    out.push(`${f(m)}–${f(m + 30)}`);
  }
  return out;
})();

export const ORDER_STATUS: Record<OrderStatus, { label: string }> = {
  payment_pending: { label: "Payment pending" },
  placed: { label: "Placed" },
  accepted: { label: "Accepted" },
  preparing: { label: "Preparing" },
  ready: { label: "Ready" },
  out_for_delivery: { label: "Out for delivery" },
  delivered: { label: "Delivered" },
  cancelled: { label: "Cancelled" },
};

/** Normal forward flow, used by "next status" buttons and the timeline. */
export const STATUS_FLOW: OrderStatus[] = [
  "placed", "accepted", "preparing", "ready", "out_for_delivery", "delivered",
];

export const nextStatus = (s: OrderStatus): OrderStatus | undefined => {
  const i = STATUS_FLOW.indexOf(s);
  return i >= 0 && i < STATUS_FLOW.length - 1 ? STATUS_FLOW[i + 1] : undefined;
};

export const ACTIVE_STATUSES: OrderStatus[] = [
  "payment_pending", "placed", "accepted", "preparing", "ready", "out_for_delivery",
];

/** Customers may cancel only before the order starts preparing. */
export const CANCELLABLE: OrderStatus[] = ["payment_pending", "placed", "accepted"];

export const PRINT_RATES = {
  bw: 200, color: 1000, // per page, single side
  doubleSideFactor: 0.8,
  binding: { none: 0, staple: 0, tape: 2000, spiral: 3000 },
} as const;

/** ₹99 Store: everything at or under this price (paise). */
export const STORE_99_MAX_PRICE = 9900;

/** Print services use stock 9999 to mean "never runs out". */
export const SERVICE_STOCK = 9999;
export const isService = (p: { stock: number }) => p.stock >= SERVICE_STOCK;
