export type DeptSlug = "print" | "stationery" | "hostel" | "food";
export type OrderStatus =
  | "payment_pending" | "placed" | "accepted" | "preparing"
  | "ready" | "out_for_delivery" | "delivered" | "cancelled";
/** "card" only appears on old orders; checkout offers UPI / online (Cashfree) and cash on delivery. */
export type PaymentMode = "upi" | "card" | "cod";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface Department {
  id: string; slug: DeptSlug; name: string; icon: string;
  isOpen: boolean; opensAt: string; closesAt: string; etaMinutes: number;
  deliveryFee: number;
  /** Set for students when the whole store is switched off, so screens don't say "opens at 9 am". */
  storeClosed?: boolean;
}

/** Whole-store switch: open, open but busy (longer delivery times), or closed. */
export type StoreMode = "open" | "rush" | "closed";

export interface Product {
  id: string; slug: string; name: string; departmentId: string;
  price: number; mrp: number; stock: number; lowStockAt: number;
  unit: string; image: string; tags: string[]; isActive: boolean;
}

export interface OrderItem { productId: string; name: string; price: number; qty: number; }

export interface Order {
  id: string; orderNo: string; groupId: string; userId: string;
  departmentId: string; items: OrderItem[]; subtotal: number;
  deliveryFee: number; total: number; paymentMode: PaymentMode;
  paymentStatus: PaymentStatus; status: OrderStatus;
  statusHistory: { status: OrderStatus; at: string }[];
  address: { hostel: string; room: string };
  /** Scheduled delivery: the slot as "HH:MM–HH:MM" (IST). Older orders may have only this. */
  slot?: string;
  /** Scheduled delivery: start of the chosen slot (ISO). Absent = deliver as soon as possible. */
  scheduledFor?: string;
  /** When the shop expects to deliver it (ISO). Set on accept and changeable by staff. */
  etaAt?: string;
  /** The student's rating after delivery. */
  feedback?: { rating: number; comment?: string; at: string };
  createdAt: string;
  assignedTo?: string;
  /** The Cashfree order that pays for this one. */
  gatewayOrderId?: string;
  /** A Cashfree refund: not accepted yet, accepted by Cashfree, or refused (do it by hand). */
  refund?: "pending" | "sent" | "failed";
  /** Filled in by the backend for staff screens. */
  customer?: { name: string; phone: string; email?: string };
}

export interface User {
  /** Students log in with `phone` (an SMS code). Only accounts from before that have an email. */
  id: string; email?: string; name: string; rollNo: string;
  hostel: string; room: string; phone: string;
  codBlocked?: boolean;
  /** Admin list only: non-cancelled orders and their total (paise). */
  orderCount?: number; totalSpent?: number;
}

export type StaffRole = "super_admin" | "manager" | "dept_staff" | "delivery";

export interface Staff {
  id: string; name: string; email: string; role: StaffRole;
  departmentIds: string[]; phone: string; isActive: boolean;
  /** False until a super admin sets a password; the account can't log in until then. */
  hasPassword?: boolean;
}

export interface PrintOptions {
  color: "bw" | "color"; sides: "single" | "double";
  copies: number; binding: PrintBinding;
  /** Laminate every printed sheet (charged per sheet; sheets stay loose). */
  laminate?: boolean;
  /**
   * Passport-size photos from an uploaded photo instead of a PDF. `copies` is the number of
   * sets (PASSPORT_PER_SET pieces each); pages is 1.
   */
  passport?: boolean;
}

/** "none" means loose sheets. */
export type PrintBinding = "none" | "staple" | "tape" | "spiral";

export interface PrintJob {
  id: string; orderId: string; userId: string; fileName: string; pages: number;
  options: PrintOptions; price: number;
  status: "queued" | "printing" | "printed"; createdAt: string;
  /** Uploaded PDF (real backend only); removed after delivery or cancellation. */
  fileId?: string;
  /** The student's note for the print shop. */
  instructions?: string;
  /** Admin list only. */
  orderNo?: string; orderStatus?: OrderStatus;
}

export interface StockMovement {
  id: string; productId: string; change: number;
  reason: "restock" | "damaged" | "correction" | "order"; by: string; at: string;
}

export interface AuditEntry {
  id: string; at: string; who: string; action: string;
  entity: string; before?: unknown; after?: unknown;
}

export interface Settings {
  /** Saving a new value applies it to every department. */
  deliveryFee: number; minOrder: number; codLimit: number; announcement: string;
  /** Delivery time promised in the shop header, in minutes. */
  etaMinutes: number;
  /** Open, rush (extra minutes added to every delivery time) or closed (no new orders). */
  storeMode: StoreMode;
  /** Minutes added to delivery times in rush mode. */
  rushExtraMinutes: number;
  /** Read-only, from the server: false when no online payment gateway is available. */
  onlinePayments?: boolean;
}

/** Uploaded print PDFs, grouped by whether they're still needed. */
export type StorageGroup = "unordered" | "queued" | "printed" | "finished";

/** Database usage for the admin Storage page. Sizes are in bytes. */
export interface StorageReport {
  /** Data plus indexes, which is what the free MongoDB plan counts. */
  usedBytes: number;
  limitBytes: number;
  /** New print uploads are refused above this, so orders and logins keep working. */
  pauseUploadsAtBytes: number;
  /** Admins see a warning once usage reaches this (400 MB on the free plan). */
  alertAtBytes: number;
  printFiles: {
    count: number;
    /** Space taken in the database (after compression). */
    storedBytes: number;
    /** What the files would take uncompressed. */
    originalBytes: number;
    groups: Record<StorageGroup, { count: number; bytes: number }>;
  };
  /** What "Free up space" would delete right now. */
  removable: { count: number; bytes: number };
}
export interface StorageCleanup { deleted: number; freedBytes: number }

export interface DayStat {
  date: string; // YYYY-MM-DD
  byDept: Record<DeptSlug, { revenue: number; orders: number }>;
}

export interface DashboardStats {
  revenue: number; orders: number; pending: number; aov: number;
  change: { revenue: number; orders: number; pending: number; aov: number };
  revenueByDept: { date: string; print: number; stationery: number; hostel: number; food: number }[];
  lowStock: Product[];
  recentOrders: Order[];
}

export interface PrintLineInfo extends PrintOptions {
  fileName: string; pages: number;
  /** Id of the uploaded PDF (real backend only). */
  fileId?: string;
  /** Note for the print shop, e.g. "only pages 3–10" or "landscape". */
  instructions?: string;
}

/** A cart line. Print jobs carry `print` and a productId starting with "print-". */
export interface CartLine {
  productId: string; name: string; price: number; deptId: string; qty: number;
  slug?: string; print?: PrintLineInfo;
}

/** What the browser does next to pay for a checkout. */
export type PaymentSession =
  | { kind: "cashfree"; mode: "production" | "sandbox"; sessionId: string }
  | { kind: "simulated" }
  /** Nothing left to pay. */
  | { kind: "none" };

export interface CreateOrderInput {
  userId: string;
  lines: CartLine[];
  address: { hostel: string; room: string };
  paymentMode: PaymentMode;
  /** Start of a delivery slot from deliverySlots(); leave out to deliver now. */
  scheduledFor?: string;
}

/** A student's feedback: about one delivered order, or about the shop in general. */
export interface Feedback {
  id: string; at: string; userId: string;
  orderId?: string; orderNo?: string;
  /** 1–5 stars; required for order feedback. */
  rating?: number;
  message: string;
  /** Filled in for staff. */
  customer?: { name: string; phone: string };
}

export interface FeedbackInput { orderId?: string; rating?: number; message: string }
