import type { Api } from "./mockApi";
import type {
  DashboardStats, DayStat, Department, Order, AuditEntry, PrintJob, Product, Settings, Staff, StockMovement, StorageCleanup, StorageReport, User,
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
  sendOtp: email => call<void>("POST", "/auth/student/send-otp", { body: { email } }),
  verifyOtp: (email, otp) => call<{ user: User; token: string }>("POST", "/auth/student/verify", { body: { email, otp } }),
  updateProfile: (_userId, patch) => call<User>("PATCH", "/me", { body: patch }),
  createOrder: ({ userId: _u, ...input }) => call<Order[]>("POST", "/orders", { body: input }),
  confirmPayment: (groupId, { fail } = {}) => call<Order[]>("POST", `/payments/${encodeURIComponent(groupId)}/confirm`, { body: { fail } }),
  getMyOrders: _userId => call<Order[]>("GET", "/me/orders"),
  getOrderGroup: groupId => call<Order[]>("GET", `/orders/group/${encodeURIComponent(groupId)}`),
  uploadPrintFile: file => call<{ fileId: string; pages: number }>("POST", "/print-files", {
    raw: file, headers: { "Content-Type": "application/pdf", "X-File-Name": encodeURIComponent(file.name) },
  }),

  identify: email => call<{ kind: "staff" | "student" }>("POST", "/auth/identify", { body: { email } }),

  // ── Staff auth
  staffLogin: email => call<void>("POST", "/auth/staff/send-otp", { body: { email } }),
  staffVerifyOtp: (email, otp) => call<{ staff: Staff; token: string }>("POST", "/auth/staff/verify", { body: { email, otp } }),

  // ── Catalog
  getDepartments: () => call<Department[]>("GET", "/departments"),
  updateDepartment: (id, patch) => call<Department>("PATCH", `/departments/${encodeURIComponent(id)}`, { body: patch }),
  getProducts: (opts = {}) => call<Product[]>("GET", "/products", { query: opts }),
  getProduct: slugOrId => call<Product>("GET", `/products/${encodeURIComponent(slugOrId)}`),
  saveProduct: input => call<Product>("POST", "/products", { body: input }),
  deleteProduct: id => call<void>("DELETE", `/products/${encodeURIComponent(id)}`),
  adjustStock: (id, change, reason) => call<Product>("POST", `/products/${encodeURIComponent(id)}/stock`, { body: { change, reason } }),
  getStockHistory: productId => call<StockMovement[]>("GET", "/stock-movements", { query: { productId } }),

  // ── Orders
  getOrders: (opts = {}) => call<Order[]>("GET", "/orders", { query: opts }),
  getOrder: id => call<Order>("GET", `/orders/${encodeURIComponent(id)}`),
  updateOrderStatus: (id, status) => call<Order>("PATCH", `/orders/${encodeURIComponent(id)}/status`, { body: { status } }),
  cancelOrder: id => call<Order>("PATCH", `/orders/${encodeURIComponent(id)}/status`, { body: { status: "cancelled" } }),
  refundOrder: id => call<Order>("POST", `/orders/${encodeURIComponent(id)}/refund`),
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
  getStorage: () => call<StorageReport>("GET", "/storage"),
  cleanupStorage: () => call<StorageCleanup>("POST", "/storage/cleanup"),
};
