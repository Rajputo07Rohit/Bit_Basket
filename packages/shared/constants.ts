import type { OrderStatus, PaymentMode } from "./types";

export const DELIVERY_FEE = 1000; // paise
export const MIN_ORDER = 0;
export const COD_LIMIT = 50000; // paise
/** Delivery time shown in the shop header until an admin changes it (minutes). */
export const DEFAULT_ETA_MINUTES = 10;
/** Minutes added to delivery times when the store is in rush mode. */
export const DEFAULT_RUSH_EXTRA_MINUTES = 15;
export const DEMO_OTP = "123456";
/** Demo build only: the sample student's mobile number. */
export const DEMO_PHONE = "9876543210";
/** Demo build only: every staff account's password. */
export const DEMO_PASSWORD = "demo1234";

export const HOSTELS = [
  "Hostel 1", "Hostel 2", "Hostel 3", "Hostel 4", "Hostel 5", "Hostel 6",
  "Hostel 7", "Hostel 8", "Hostel 9", "Hostel 10", "Hostel 11", "Hostel 12",
  "Girls Hostel 1", "Girls Hostel 2", "Girls Hostel 3",
] as const;

/** How each payment mode is shown. "card" only exists on old orders. */
export const PAYMENT_LABEL: Record<PaymentMode, string> = { upi: "UPI / Online", card: "Card", cod: "Cash on delivery" };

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
  /** Double-sided, per sheet of paper printed on both sides (2 pages). */
  doubleSheet: { bw: 300, color: 1500 },
  binding: { none: 0, staple: 0, tape: 2000, spiral: 3000 },
  /** Lamination, per A4 sheet laminated. */
  lamination: 2000,
  /** Passport-size photos: one set of PASSPORT_PER_SET pieces. */
  passportSet: 3500,
} as const;

export const PASSPORT_PER_SET = 5;


/** Print services use stock 9999 to mean "never runs out". */
export const SERVICE_STOCK = 9999;
export const isService = (p: { stock: number }) => p.stock >= SERVICE_STOCK;
