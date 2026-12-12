import type { Api } from "./mockApi";
import type {
  DashboardStats, DayStat, Department, Feedback, Order, AuditEntry, PaymentSession, PrintJob, Product, Settings, Staff, StockMovement, StorageCleanup, StorageReport, User,
} from "../types";

/**
 * Real backend client (backend). Exposes the same functions as mockApi, so screens
 * don't change when VITE_USE_MOCK is turned off. Locally the Vite dev server proxies
 * /api to the backend; set VITE_API_URL when the API lives on another host.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api";

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** The admin app calls this after login / on reload, and with null on logout. */
export const setAuthToken = (t: string | null) => { token = t; };
/** Called when the server says the session is no longer valid (expired, account disabled). */
export const setOnUnauthorized = (fn: (() => void) | null) => { onUnauthorized = fn; };

type Query = Record<string, string | number | boolean | string[] | undefined | null>;

async function call<T>(method: string, path: string, { body, query, raw, headers: extra, blob }: {
  body?: unknown; query?: Query; raw?: Blob; headers?: Record<string, string>; blob?: boolean;
} = {}): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}${qs.size ? `?${qs}` : ""}`, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...extra,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  if (blob && res.ok) return (await res.blob()) as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // A 401 on a logged-in request means the session is gone; login steps handle their own 401s.
    if (res.status === 401 && token && !path.startsWith("/auth/")) onUnauthorized?.();
    throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const httpApi: Api = {
  // ── Students (customer app). The userId arguments are kept for the shared signature;
  // the server always uses the logged-in student from the token.
  sendOtp: phone => call<void>("POST", "/auth/student/send-otp", { body: { phone } }),
  verifyOtp: (phone, otp) => call<{ user: User; token: string }>("POST", "/auth/student/verify", { body: { phone, otp } }),
  updateProfile: (_userId, patch) => call<User>("PATCH", "/me", { body: patch }),
  createOrder: ({ userId: _u, ...input }) => call<Order[]>("POST", "/orders", { body: input }),
  startPayment: groupId => call<PaymentSession>("POST", `/payments/${encodeURIComponent(groupId)}/start`),
  confirmPayment: (groupId, { fail } = {}) => call<Order[]>("POST", `/payments/${encodeURIComponent(groupId)}/confirm`, { body: { fail } }),
  getMyOrders: _userId => call<Order[]>("GET", "/me/orders"),
  getOrderGroup: groupId => call<Order[]>("GET", `/orders/group/${encodeURIComponent(groupId)}`),
  uploadPrintFile: file => call<{ fileId: string; pages: number }>("POST", "/print-files", {
    raw: file, headers: { "Content-Type": file.type === "image/jpeg" ? "image/jpeg" : "application/pdf", "X-File-Name": encodeURIComponent(file.name) },
  }),

  // ── Staff auth
  staffLogin: (email, password) => call<{ staff: Staff; token: string }>("POST", "/auth/staff/login", { body: { email, password } }),
  changeStaffPassword: (current, next) => call<{ token: string }>("POST", "/auth/staff/password", { body: { current, next } }),

  // ── Catalog
  getDepartments: () => call<Department[]>("GET", "/departments"),
  updateDepartment: (id, patch) => call<Department>("PATCH", `/departments/${encodeURIComponent(id)}`, { body: patch }),
  getProducts: (opts = {}) => call<Product[]>("GET", "/products", { query: opts }),
  getProduct: slugOrId => call<Product>("GET", `/products/${encodeURIComponent(slugOrId)}`),
  saveProduct: input => call<Product>("POST", "/products", { body: input }),
  async uploadProductImage(file) {
    const sig = await call<{ cloudName: string; apiKey: string; signature: string; timestamp: number; folder: string; transformation: string }>("POST", "/product-images/sign");
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", sig.apiKey);
    form.append("timestamp", String(sig.timestamp));
    form.append("signature", sig.signature);
    form.append("folder", sig.folder);
    form.append("transformation", sig.transformation);
    let res: Response;
    try {
      res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/image/upload`, { method: "POST", body: form });
    } catch {
      throw new Error("Couldn't reach Cloudinary. Check your connection and try again.");
    }
    const data = await res.json().catch(() => null) as { secure_url?: string; error?: { message?: string } } | null;
    if (!res.ok || !data?.secure_url) throw new Error(`Photo upload failed: ${data?.error?.message ?? res.status}`);
    return data.secure_url;
  },
  deleteProduct: (id, { permanent } = {}) => call<void>("DELETE", `/products/${encodeURIComponent(id)}`, { query: { permanent: permanent || undefined } }),
  adjustStock: (id, change, reason) => call<Product>("POST", `/products/${encodeURIComponent(id)}/stock`, { body: { change, reason } }),
  getStockHistory: productId => call<StockMovement[]>("GET", "/stock-movements", { query: { productId } }),

  // ── Orders
  getOrders: (opts = {}) => call<Order[]>("GET", "/orders", { query: opts }),
  getOrder: id => call<Order>("GET", `/orders/${encodeURIComponent(id)}`),
  updateOrderStatus: (id, status) => call<Order>("PATCH", `/orders/${encodeURIComponent(id)}/status`, { body: { status } }),
  cancelOrder: id => call<Order>("PATCH", `/orders/${encodeURIComponent(id)}/status`, { body: { status: "cancelled" } }),
  refundOrder: id => call<Order>("POST", `/orders/${encodeURIComponent(id)}/refund`),
  setOrderEta: (id, minutes) => call<Order>("PATCH", `/orders/${encodeURIComponent(id)}/eta`, { body: { minutes } }),
  assignDelivery: (orderId, staffId) => call<Order>("POST", `/orders/${encodeURIComponent(orderId)}/assign`, { body: { staffId } }),

  // ── Print
  getPrintJobs: () => call<PrintJob[]>("GET", "/print-jobs"),
  getPrintFile: id => call<Blob>("GET", `/print-jobs/${encodeURIComponent(id)}/file`, { blob: true }),
  updatePrintJob: (id, status) => call<PrintJob>("PATCH", `/print-jobs/${encodeURIComponent(id)}`, { body: { status } }),

  // ── Admin
  getUsers: (opts = {}) => call<User[]>("GET", "/users", { query: opts }),
  setCodBlocked: (userId, blocked) => call<User>("PATCH", `/users/${encodeURIComponent(userId)}/cod`, { body: { blocked } }),
  getStaff: () => call<Staff[]>("GET", "/staff"),
  saveStaff: input => call<Staff>("POST", "/staff", { body: input }),
  deleteStaff: id => call<void>("DELETE", `/staff/${encodeURIComponent(id)}`),
  getSettings: () => call<Settings>("GET", "/settings"),
  saveSettings: patch => call<Settings>("PUT", "/settings", { body: patch }),
  getDashboard: date => call<DashboardStats>("GET", "/dashboard", { query: { date } }),
  getStats: (opts = {}) => call<DayStat[]>("GET", "/stats", { query: opts }),
  getAuditLog: () => call<AuditEntry[]>("GET", "/audit"),
  sendFeedback: ({ userId: _u, ...input }) => call<Feedback>("POST", "/feedback", { body: input }),
  getFeedback: () => call<Feedback[]>("GET", "/feedback"),
  getStorage: () => call<StorageReport>("GET", "/storage"),
  cleanupStorage: () => call<StorageCleanup>("POST", "/storage/cleanup"),
};
