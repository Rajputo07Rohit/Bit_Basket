import { db, save, audit } from "../mock/db";
import { stats } from "../mock/stats";
import type {
  CreateOrderInput, DashboardStats, Department, Feedback, FeedbackInput, Order, OrderStatus, PaymentSession, PrintJob,
  Product, Settings, Staff, StockMovement, StorageCleanup, StorageReport, User,
} from "../types";
import { ACTIVE_STATUSES, DEMO_OTP, DEMO_PASSWORD, isService } from "../constants";
import { isValidSlot, slotRange } from "../schedule";
import { groupBy } from "../format";
import { computePrintPrice, describePrint, MAX_PRINT_PAGES, PRINT_DEPT_ID } from "../print";

const wait = (ms = 400) => new Promise(r => setTimeout(r, ms + Math.random() * 300));
/** Always hand out copies so callers (and TanStack Query's cache) never share objects with the db. */
const out = <T>(x: T): T => structuredClone(x);
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const notFound = (what: string): never => { throw new Error(`${what} not found`); };
const ymd = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const findOrder = (id: string) => db.orders.find(o => o.id === id) ?? notFound("Order");
const findProduct = (id: string) => db.products.find(p => p.id === id) ?? notFound("Product");

function changeStock(productId: string, change: number, reason: StockMovement["reason"]) {
  const p = db.products.find(x => x.id === productId);
  if (!p || isService(p)) return; // print jobs and services have no stock
  p.stock = Math.max(0, p.stock + change);
  db.stockMovements.unshift({ id: uid("sm"), productId, change, reason, by: "system", at: new Date().toISOString() });
}

function setStatus(o: Order, status: OrderStatus) {
  if (status === "cancelled" && o.status !== "cancelled") {
    o.items.forEach(i => changeStock(i.productId, i.qty, "correction"));
    if (o.paymentStatus === "paid") o.paymentStatus = "refunded";
  }
  o.status = status;
  o.statusHistory.push({ status, at: new Date().toISOString() });
  if (status === "delivered" && o.paymentMode === "cod") o.paymentStatus = "paid";
  if (status === "accepted" && !o.etaAt) o.etaAt = defaultEta(o);
}

/** Expected delivery when an order is accepted: the slot's end, or now + the department's time. */
function defaultEta(o: Order) {
  if (o.scheduledFor) return new Date(new Date(o.scheduledFor).getTime() + 30 * 60_000).toISOString();
  const mins = db.departments.find(d => d.id === o.departmentId)?.etaMinutes ?? db.settings.etaMinutes;
  return new Date(Date.now() + mins * 60_000).toISOString();
}

function buildOrders(input: CreateOrderInput): Order[] {
  const user = db.users.find(u => u.id === input.userId) ?? notFound("User");
  if (!input.lines.length) throw new Error("Your cart is empty");
  if (input.paymentMode === "card") throw new Error("Pay by UPI / online or cash on delivery");
  if (input.scheduledFor && !isValidSlot(input.scheduledFor)) throw new Error("That delivery slot is no longer available, please pick another");

  for (const line of input.lines) {
    if (line.print) {
      const dept = db.departments.find(d => d.id === PRINT_DEPT_ID)!;
      if (!dept.isOpen) throw new Error(`${dept.name} is closed right now`);
      if (line.print.pages < 1 || line.print.pages > MAX_PRINT_PAGES) throw new Error("Page count looks wrong, please check the file");
      continue;
    }
    const p = findProduct(line.productId);
    const dept = db.departments.find(d => d.id === p.departmentId)!;
    if (!p.isActive) throw new Error(`${p.name} is no longer available`);
    if (!dept.isOpen) throw new Error(`${dept.name} is closed right now`);
    if (!isService(p) && p.stock < line.qty) throw new Error(`Only ${p.stock} left of ${p.name}`);
  }

  const groupId = uid("g");
  const now = new Date().toISOString();
  let next = Math.max(...db.orders.map(o => Number(o.orderNo.slice(2)) || 0), 10000) + 1;
  const byDept = groupBy(input.lines, l => l.deptId);

  const orders = Object.entries(byDept).map(([deptId, lines]): Order => {
    const dept = db.departments.find(d => d.id === deptId)!;
    // Prices come from the db, never from the client.
    const items = lines!.map(l => {
      if (l.print) {
        const { fileName, pages, ...opts } = l.print;
        return { productId: l.productId, name: `${fileName} (${describePrint(pages, opts)})`, price: computePrintPrice(pages, opts).total, qty: 1 };
      }
      const p = findProduct(l.productId);
      return { productId: p.id, name: p.name, price: p.price, qty: l.qty };
    });
    const subtotal = items.reduce((t, i) => t + i.price * i.qty, 0);
    const deliveryFee = dept.deliveryFee ?? db.settings.deliveryFee;
    const pending = input.paymentMode !== "cod";
    return {
      id: uid("o"), orderNo: `BB${next++}`, groupId, userId: user.id, departmentId: deptId,
      items, subtotal, deliveryFee, total: subtotal + deliveryFee,
      paymentMode: input.paymentMode, paymentStatus: "pending",
      status: pending ? "payment_pending" : "placed",
      statusHistory: [{ status: pending ? "payment_pending" : "placed", at: now }],
      address: input.address, createdAt: now,
      ...(input.scheduledFor && { scheduledFor: input.scheduledFor, slot: slotRange(input.scheduledFor) }),
    };
  });

  if (input.paymentMode === "cod") {
    if (user.codBlocked) throw new Error("Cash on delivery is not available on your account");
    const total = orders.reduce((t, o) => t + o.total, 0);
    if (total > db.settings.codLimit) throw new Error("Order total is above the cash on delivery limit");
  }
  return orders;
}

function buildStats(date: string): DashboardStats {
  const prev = new Date(date); prev.setDate(prev.getDate() - 1);
  const day = (d: string) => db.orders.filter(o => ymd(o.createdAt) === d && o.status !== "payment_pending");
  const summarise = (list: Order[]) => {
    const valid = list.filter(o => o.status !== "cancelled");
    const revenue = valid.reduce((t, o) => t + o.total, 0);
    return {
      revenue, orders: valid.length,
      pending: list.filter(o => ACTIVE_STATUSES.includes(o.status)).length,
      aov: valid.length ? Math.round(revenue / valid.length) : 0,
    };
  };
  const today = summarise(day(date));
  const yest = summarise(day(ymd(prev)));
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
  const slugOf = Object.fromEntries(db.departments.map(d => [d.id, d.slug]));

  const todayByDept = { print: 0, stationery: 0, hostel: 0, food: 0 };
  day(date).filter(o => o.status !== "cancelled").forEach(o => { todayByDept[slugOf[o.departmentId] as keyof typeof todayByDept] += o.total; });

  return {
    ...today,
    change: {
      revenue: pct(today.revenue, yest.revenue), orders: pct(today.orders, yest.orders),
      pending: pct(today.pending, yest.pending), aov: pct(today.aov, yest.aov),
    },
    revenueByDept: [
      ...stats.filter(s => s.date < date).slice(-6).map(s => ({
        date: s.date,
        print: s.byDept.print.revenue, stationery: s.byDept.stationery.revenue,
        hostel: s.byDept.hostel.revenue, food: s.byDept.food.revenue,
      })),
      { date, ...todayByDept },
    ],
    lowStock: db.products.filter(p => p.isActive && !isService(p) && p.stock <= p.lowStockAt),
    recentOrders: db.orders.filter(o => o.status !== "payment_pending").slice(0, 8),
  };
}

export const mockApi = {
  // ── Auth (students): mobile number + SMS code (always DEMO_OTP here)
  async sendOtp(phone: string) {
    await wait();
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Enter a 10-digit mobile number");
  },
  async verifyOtp(phone: string, otp: string) {
    await wait();
    if (otp !== DEMO_OTP) throw new Error("Wrong OTP");
    let user = db.users.find(u => u.phone === phone);
    if (!user) {
      // New student: blank profile, so the app sends them to /profile/setup.
      user = { id: uid("u"), name: "", rollNo: "", hostel: "", room: "", phone };
      db.users.push(user); save();
    }
    return { user: out(user), token: "demo" };
  },
  async updateProfile(userId: string, patch: Partial<Omit<User, "id" | "email" | "phone">>) {
    await wait();
    const u = db.users.find(x => x.id === userId) ?? notFound("User");
    Object.assign(u, patch); save();
    return out(u);
  },

  // ── Auth (staff): email + password. Every demo account uses DEMO_PASSWORD.
  async staffLogin(email: string, password: string) {
    await wait();
    const s = db.staff.find(x => x.email === email.trim().toLowerCase() && x.isActive);
    if (!s || password !== DEMO_PASSWORD) throw new Error("Wrong email or password");
    return { staff: out<Staff>({ ...s, hasPassword: true }), token: "demo-staff" };
  },
  async changeStaffPassword(_current: string, _next: string) {
    await wait();
    return { token: "demo-staff" };
  },

  // ── Catalog
  async getDepartments() { await wait(); return out(db.departments); },
  async updateDepartment(id: string, patch: Partial<Omit<Department, "id" | "slug">>) {
    await wait();
    const d = db.departments.find(x => x.id === id) ?? notFound("Department");
    const before = { ...d };
    Object.assign(d, patch);
    audit("department.update", d.name, before, { ...d }); save();
    return out(d);
  },

  /** `dept` accepts a department id or slug. Admin passes includeInactive. */
  async getProducts({ dept, q, includeInactive, goodsOnly }: {
    dept?: string; q?: string; includeInactive?: boolean;
    /** Leave out print services (per-page items). */ goodsOnly?: boolean;
  } = {}) {
    await wait();
    const d = !dept ? undefined : db.departments.find(x => x.id === dept || x.slug === dept);
    const needle = q?.trim().toLowerCase();
    return out(db.products.filter(p =>
      (includeInactive || p.isActive) &&
      (!dept || p.departmentId === d?.id) &&
      (!goodsOnly || !isService(p)) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.tags.some(t => t.includes(needle)))));
  },
  async getProduct(slugOrId: string) {
    await wait();
    return out(db.products.find(p => p.slug === slugOrId || p.id === slugOrId) ?? notFound("Product"));
  },
  async saveProduct(input: Omit<Product, "id"> & { id?: string }) {
    await wait();
    const i = input.id ? db.products.findIndex(p => p.id === input.id) : -1;
    if (db.products.some(p => p.slug === input.slug && p.id !== input.id)) throw new Error("Slug already in use");
    const product: Product = { ...input, id: input.id ?? uid("p") };
    if (i >= 0) {
      audit("product.update", product.name, db.products[i], product);
      db.products[i] = product;
    } else {
      audit("product.create", product.name, undefined, product);
      db.products.push(product);
    }
    save();
    return out(product);
  },
  /** Demo build: no Cloudinary, so the photo is kept in the browser as a data URL. */
  async uploadProductImage(file: File) {
    await wait();
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Couldn't read that photo"));
      r.readAsDataURL(file);
    });
  },
  /** Archives the product, or with `permanent` removes it for good (old orders keep their copy). */
  async deleteProduct(id: string, { permanent = false }: { permanent?: boolean } = {}) {
    await wait();
    const p = findProduct(id);
    if (permanent) {
      db.products.splice(db.products.indexOf(p), 1);
      db.stockMovements = db.stockMovements.filter(m => m.productId !== id);
      audit("product.purge", p.name, { ...p }, undefined); save();
      return;
    }
    audit("product.delete", p.name, { isActive: p.isActive }, { isActive: false });
    p.isActive = false; save();
  },
  async adjustStock(id: string, change: number, reason: StockMovement["reason"]) {
    await wait();
    const p = findProduct(id);
    const before = p.stock;
    p.stock = Math.max(0, p.stock + change);
    db.stockMovements.unshift({ id: uid("sm"), productId: id, change, reason, by: "admin", at: new Date().toISOString() });
    audit("stock.adjust", p.name, { stock: before }, { stock: p.stock, reason });
    save();
    return out(p);
  },
  async getStockHistory(productId?: string) {
    await wait();
    return out(db.stockMovements.filter(m => !productId || m.productId === productId));
  },

  // ── Orders
  async createOrder(input: CreateOrderInput) {
    await wait(800);
    if (Math.random() < 0.05) throw new Error("Network error, please retry"); // exercise the error UI
    if (db.settings.storeMode === "closed") throw new Error("BitBasket is closed right now. Please try again later.");
    const orders = buildOrders(input);
    orders.forEach(o => o.items.forEach(i => changeStock(i.productId, -i.qty, "order")));
    // Print lines become jobs in the admin print queue.
    const printOrder = orders.find(o => o.departmentId === PRINT_DEPT_ID);
    input.lines.filter(l => l.print).forEach(l => {
      const { fileName, pages, fileId: _f, instructions, ...options } = l.print!;
      db.printJobs.unshift({
        id: uid("pj"), orderId: printOrder!.id, userId: input.userId, fileName, pages, options, ...(instructions && { instructions }),
        price: computePrintPrice(pages, options).total, status: "queued", createdAt: new Date().toISOString(),
      });
    });
    db.orders.unshift(...orders); save();
    return out(orders);
  },
  async startPayment(_groupId: string): Promise<PaymentSession> { return { kind: "simulated" }; },
  /** Mock payment gateway: 2 s, then success unless `fail` is set. */
  async confirmPayment(groupId: string, { fail = false }: { fail?: boolean } = {}) {
    await wait(2000);
    const group = db.orders.filter(o => o.groupId === groupId);
    if (!group.length) notFound("Payment");
    group.forEach(o => {
      if (fail) { o.paymentStatus = "failed"; return; }
      o.paymentStatus = "paid";
      if (o.status === "payment_pending") setStatus(o, "placed");
    });
    save();
    return out(group);
  },
  async getMyOrders(userId: string) {
    await wait();
    return out(db.orders.filter(o => o.userId === userId));
  },
  async getOrders({ status, dept, q }: { status?: OrderStatus[]; dept?: string; q?: string } = {}) {
    await wait();
    const needle = q?.trim().toLowerCase();
    return out(db.orders.filter(o =>
      (!status || status.includes(o.status)) &&
      (!dept || o.departmentId === dept) &&
      (!needle || o.orderNo.toLowerCase().includes(needle))));
  },
  async getOrder(id: string) { await wait(); return out(findOrder(id)); },
  async getOrderGroup(groupId: string) {
    await wait();
    return out(db.orders.filter(o => o.groupId === groupId));
  },
  async updateOrderStatus(id: string, status: OrderStatus) {
    await wait();
    const o = findOrder(id);
    const before = o.status;
    setStatus(o, status);
    audit("order.status", o.orderNo, { status: before }, { status });
    save();
    return out(o);
  },
  async cancelOrder(id: string) { return mockApi.updateOrderStatus(id, "cancelled"); },
  /** Staff set when the order will reach the student: `minutes` from now. */
  async setOrderEta(id: string, minutes: number) {
    await wait();
    const o = findOrder(id);
    if (["delivered", "cancelled", "payment_pending"].includes(o.status)) throw new Error("This order can't get a delivery time now");
    const before = o.etaAt;
    o.etaAt = new Date(Date.now() + minutes * 60_000).toISOString();
    audit("order.eta", o.orderNo, { etaAt: before ?? null }, { etaAt: o.etaAt }); save();
    return out(o);
  },
  async refundOrder(id: string) {
    await wait();
    const o = findOrder(id);
    if (o.paymentStatus !== "paid") throw new Error("Only paid orders can be refunded");
    audit("payment.refund", o.orderNo, { paymentStatus: o.paymentStatus }, { paymentStatus: "refunded" });
    o.paymentStatus = "refunded"; save();
    return out(o);
  },
  async assignDelivery(orderId: string, staffId: string) {
    await wait();
    const o = findOrder(orderId);
    o.assignedTo = staffId;
    if (o.status === "ready") setStatus(o, "out_for_delivery");
    audit("delivery.assign", o.orderNo, undefined, { assignedTo: staffId });
    save();
    return out(o);
  },

  // ── Print
  /** The mock keeps no files; the page count comes from the browser. */
  async uploadPrintFile(file: File) { await wait(300); return { fileId: `mock-${file.name}`, pages: file.type === "image/jpeg" ? 1 : 0 }; },
  async getPrintFile(_jobId: string): Promise<Blob> { await wait(); throw new Error("Files aren't stored in the demo build"); },
  async getPrintJobs() { await wait(); return out(db.printJobs); },
  async updatePrintJob(id: string, status: PrintJob["status"]) {
    await wait();
    const j = db.printJobs.find(x => x.id === id) ?? notFound("Print job");
    audit("print.status", j.fileName, { status: j.status }, { status });
    j.status = status; save();
    return out(j);
  },

  // ── Admin: people, settings, reports
  async getUsers({ q }: { q?: string } = {}) {
    await wait();
    const n = q?.trim().toLowerCase();
    return out(db.users.filter(u => !n || [u.name, u.phone, u.rollNo, u.email ?? ""].some(f => f.toLowerCase().includes(n))));
  },
  async setCodBlocked(userId: string, blocked: boolean) {
    await wait();
    const u = db.users.find(x => x.id === userId) ?? notFound("User");
    audit("student.cod", u.phone, { codBlocked: !!u.codBlocked }, { codBlocked: blocked });
    u.codBlocked = blocked; save();
    return out(u);
  },
  async getStaff() {
    await wait();
    return out(db.staff);
  },
  async saveStaff({ password: _pw, ...input }: Omit<Staff, "id" | "hasPassword"> & { id?: string; password?: string }) {
    await wait();
    const i = input.id ? db.staff.findIndex(s => s.id === input.id) : -1;
    const s: Staff = { ...(i >= 0 ? db.staff[i] : {}), ...input, id: input.id ?? uid("s") };
    if (i >= 0) db.staff[i] = s; else db.staff.push(s);
    audit(i >= 0 ? "staff.update" : "staff.create", s.email, undefined, { role: s.role, departmentIds: s.departmentIds });
    save();
    return out(s);
  },
  async deleteStaff(id: string) {
    await wait();
    const i = db.staff.findIndex(s => s.id === id);
    if (i < 0) notFound("Staff member");
    const [s] = db.staff.splice(i, 1);
    audit("staff.delete", s.email, { name: s.name, role: s.role }, undefined); save();
  },
  async getSettings() { await wait(); return out(db.settings); },
  async saveSettings(patch: Partial<Settings>) {
    await wait();
    const before = { ...db.settings };
    // The delivery fee is one setting for the whole shop: saving it updates every department.
    if (patch.deliveryFee !== undefined) db.departments.forEach(d => { d.deliveryFee = patch.deliveryFee!; });
    Object.assign(db.settings, patch);
    audit("settings.update", "settings", before, { ...db.settings }); save();
    return out(db.settings);
  },
  async getDashboard(date = ymd(new Date())) { await wait(); return out(buildStats(date)); },
  async getStats(_opts: { days?: number; to?: string } = {}) { await wait(); return out(stats); },
  async getAuditLog() { await wait(); return out(db.auditLog); },

  // ── Feedback
  async sendFeedback(input: FeedbackInput & { userId: string }) {
    await wait();
    const message = input.message.trim();
    let order: Order | undefined;
    if (input.orderId) {
      order = findOrder(input.orderId);
      if (order.userId !== input.userId) notFound("Order");
      if (order.status !== "delivered") throw new Error("You can rate an order once it's delivered");
      if (order.feedback) throw new Error("You've already rated this order");
      if (!input.rating || input.rating < 1 || input.rating > 5) throw new Error("Pick 1 to 5 stars");
    } else if (message.length < 3) throw new Error("Write a few words");
    const at = new Date().toISOString();
    const f: Feedback = { id: uid("f"), at, userId: input.userId, message, ...(input.rating && { rating: input.rating }), ...(order && { orderId: order.id, orderNo: order.orderNo }) };
    db.feedback.unshift(f);
    if (order) order.feedback = { rating: input.rating!, ...(message && { comment: message }), at };
    save();
    return out(f);
  },
  async getFeedback(): Promise<Feedback[]> {
    await wait();
    const users = new Map(db.users.map(u => [u.id, u]));
    return out(db.feedback.map(f => ({ ...f, customer: users.has(f.userId) ? { name: users.get(f.userId)!.name, phone: users.get(f.userId)!.phone } : undefined })));
  },
  /** The demo build keeps no files, so storage is always empty here. */
  async getStorage(): Promise<StorageReport> {
    await wait();
    const none = { count: 0, bytes: 0 };
    return {
      usedBytes: 0, limitBytes: 512 * 1024 * 1024, pauseUploadsAtBytes: 481 * 1024 * 1024, alertAtBytes: 450 * 1024 * 1024,
      printFiles: { count: 0, storedBytes: 0, originalBytes: 0, groups: { unordered: none, queued: none, printed: none, finished: none } },
      removable: none,
    };
  },
  async cleanupStorage(): Promise<StorageCleanup> { await wait(); return { deleted: 0, freedBytes: 0 }; },
};

export type Api = typeof mockApi;
