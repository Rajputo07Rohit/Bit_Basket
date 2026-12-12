/**
 * Order rules shared by the staff and student routes: placing orders, status changes,
 * payments and stock. Prices, stock and opening hours always come from the database,
 * never from the client.
 */
import type { CreateOrderInput, Order, OrderStatus, PaymentMode, Settings, StockMovement } from "@bit/shared/types";
import { CANCELLABLE, DEFAULT_ETA_MINUTES, DEFAULT_RUSH_EXTRA_MINUTES, isService, STATUS_FLOW } from "@bit/shared/constants";
import { isValidSlot, slotRange } from "@bit/shared/schedule";
import { computePrintPrice, describePrint, MAX_PRINT_COPIES, MAX_PRINT_INSTRUCTIONS, MAX_PRINT_PAGES, PRINT_BINDINGS, PRINT_DEPT_ID } from "@bit/shared/print";
import { ObjectId } from "mongodb";
import { newId, out, type Collections } from "./db";
import { badRequest, HttpError, nowIso } from "./http";
import type { Gateway } from "./cashfree";
import { PAYMENT_WINDOW_MS, sendRefund, syncPayment } from "./payments";

export { PAYMENT_WINDOW_MS };


export const DEFAULT_SETTINGS: Settings = {
  deliveryFee: 1000, minOrder: 0, codLimit: 50000, announcement: "", etaMinutes: DEFAULT_ETA_MINUTES,
  storeMode: "open", rushExtraMinutes: DEFAULT_RUSH_EXTRA_MINUTES,
};
export async function readSettings(c: Collections): Promise<Settings> {
  const s = await c.settings.findOne({ _id: "global" });
  if (!s) return DEFAULT_SETTINGS;
  const { _id, ...rest } = s;
  return { ...DEFAULT_SETTINGS, ...rest };
}

/** Extra delivery minutes right now: the rush-mode add-on, or 0. */
export const rushMinutes = (s: Settings) => (s.storeMode === "rush" ? s.rushExtraMinutes : 0);

/** Atomic stock change that never goes below zero. Services (stock 9999) are left alone. */
export async function changeStock(c: Collections, productId: string, change: number, reason: StockMovement["reason"], by: string) {
  const res = await c.products.updateOne(
    { _id: productId, stock: { $lt: 9999 } },
    [{ $set: { stock: { $max: [0, { $add: ["$stock", change] }] } } }],
  );
  if (res.modifiedCount) await c.stockMovements.insertOne({ _id: newId("sm"), productId, change, reason, by, at: nowIso() });
}

/** Takes `qty` out of stock only if that many are left. Returns false when there isn't enough. */
async function reserveStock(c: Collections, productId: string, qty: number) {
  const res = await c.products.updateOne({ _id: productId, stock: { $gte: qty, $lt: 9999 } }, { $inc: { stock: -qty } });
  return res.modifiedCount === 1;
}

/**
 * Allowed moves: forward along the normal flow (skipping steps is fine), or cancel
 * anything not yet delivered. Unpaid online orders can only be cancelled.
 */
function checkTransition(o: Order, to: OrderStatus) {
  if (o.status === to) throw badRequest(`Order is already ${to.replace(/_/g, " ")}`);
  if (o.status === "delivered" || o.status === "cancelled") throw badRequest(`Order is ${o.status} and can't change`);
  if (to === "cancelled") return;
  if (o.status === "payment_pending") throw badRequest("Order is waiting for payment; it can only be cancelled");
  if (to === "payment_pending" || STATUS_FLOW.indexOf(to) < STATUS_FLOW.indexOf(o.status)) throw badRequest("Orders can't move backwards");
}

/**
 * Change an order's status and apply the side effects: cancelling puts stock back and
 * refunds a paid order; delivering a cash order marks it paid. Finished orders' print
 * files are deleted. The status is updated first (guarded), so side effects run once.
 */
export async function applyStatus(c: Collections, o: Order, to: OrderStatus, by: string, gateway?: Gateway): Promise<Order> {
  checkTransition(o, to);
  const set: Partial<Order> = { status: to };
  if (to === "cancelled" && o.paymentStatus === "paid") {
    set.paymentStatus = "refunded";
    if (o.gatewayOrderId) set.refund = "pending"; // real money, sent back through Cashfree below
  }
  if (to === "delivered" && o.paymentMode === "cod") set.paymentStatus = "paid";
  if (to === "accepted" && !o.etaAt) set.etaAt = await defaultEta(c, o);
  const after = await c.orders.findOneAndUpdate(
    { _id: o.id, status: o.status }, // guards against two people changing it at once
    { $set: set, $push: { statusHistory: { status: to, at: nowIso() } } },
    { returnDocument: "after" },
  );
  if (!after) throw badRequest("Someone else just updated this order, please refresh");
  if (set.refund) await sendRefund(c, gateway, o.id);
  if (to === "cancelled") for (const i of o.items) await changeStock(c, i.productId, i.qty, "correction", by);
  if (to === "cancelled" || to === "delivered") await deletePrintFiles(c, o.id);
  return out(after) as Order;
}

/**
 * Expected delivery when an order is accepted: the end of its slot when scheduled, otherwise
 * now plus the department's delivery time. Staff can change it on the order page.
 */
async function defaultEta(c: Collections, o: Order) {
  if (o.scheduledFor) return new Date(new Date(o.scheduledFor).getTime() + 30 * 60_000).toISOString();
  const dept = await c.departments.findOne({ _id: o.departmentId });
  const settings = await readSettings(c);
  const mins = (dept?.etaMinutes ?? settings.etaMinutes) + rushMinutes(settings);
  return new Date(Date.now() + mins * 60_000).toISOString();
}

/** Staff set when an open order will reach the student: `minutes` from now. */
export async function setEta(c: Collections, o: Order, minutes: number) {
  if (["delivered", "cancelled", "payment_pending"].includes(o.status)) throw badRequest("This order can't get a delivery time now");
  const etaAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const after = await c.orders.findOneAndUpdate({ _id: o.id }, { $set: { etaAt } }, { returnDocument: "after" });
  return out(after!) as Order;
}

/** Students may cancel their own order until it starts preparing. */
export async function cancelByStudent(c: Collections, o: Order, studentName: string, gateway?: Gateway) {
  if (!CANCELLABLE.includes(o.status)) throw badRequest("This order is already being prepared and can't be cancelled");
  return applyStatus(c, o, "cancelled", studentName || "student", gateway);
}

/** The uploaded PDFs behind an order's print jobs; removed once they're no longer needed. */
export async function deletePrintFiles(c: Collections, orderId: string) {
  const jobs = await c.printJobs.find({ orderId, fileId: { $exists: true } } as never).toArray() as unknown as { fileId?: string }[];
  for (const j of jobs) {
    if (!j.fileId) continue;
    await c.printFiles.delete(new ObjectId(j.fileId)).catch(() => { /* already gone */ });
  }
}

async function nextOrderNumbers(c: Collections, n: number) {
  // First use: start after the highest existing order number.
  if (!(await c.counters.findOne({ _id: "orderNo" }))) {
    const all = await c.orders.find({}, { projection: { orderNo: 1 } }).toArray();
    const max = Math.max(10000, ...all.map(o => Number(o.orderNo.slice(2)) || 0));
    await c.counters.updateOne({ _id: "orderNo" }, { $setOnInsert: { seq: max } }, { upsert: true });
  }
  const doc = await c.counters.findOneAndUpdate({ _id: "orderNo" }, { $inc: { seq: n } }, { returnDocument: "after" });
  const last = doc!.seq;
  return Array.from({ length: n }, (_, i) => `BB${last - n + 1 + i}`);
}

/**
 * Validates a cart and turns it into one order per department (all sharing a groupId),
 * reserving stock as it goes. If anything fails, reserved stock is released again.
 */
export async function placeOrders(c: Collections, userId: string, input: Omit<CreateOrderInput, "userId">): Promise<Order[]> {
  const user = await c.users.findOne({ _id: userId });
  if (!user) throw new HttpError(401, "Please log in again");
  if (!user.name || !user.phone) throw badRequest("Please complete your profile first");
  if (!input.lines.length) throw badRequest("Your cart is empty");
  if (input.paymentMode === "card") throw badRequest("Pay by UPI / online or cash on delivery");
  if (input.paymentMode === "cod" && user.codBlocked) throw badRequest("Cash on delivery is not available on your account");
  if (input.scheduledFor && !isValidSlot(input.scheduledFor)) throw badRequest("That delivery slot is no longer available, please pick another");

  const settings = await readSettings(c);
  if (settings.storeMode === "closed") throw badRequest("BitBasket is closed right now. Please try again later.");
  const depts = new Map((await c.departments.find().toArray()).map(d => [d._id, d]));
  const productIds = input.lines.filter(l => !l.print).map(l => l.productId);
  const products = new Map((await c.products.find({ _id: { $in: productIds } }).toArray()).map(p => [p._id, p]));

  // Build priced items per department; nothing is written yet.
  type Item = Order["items"][number] & { deptId: string; print?: NonNullable<CreateOrderInput["lines"][number]["print"]> };
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const line of input.lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 50) throw badRequest("Quantity looks wrong, please check your cart");
    if (line.print) {
      const dept = depts.get(PRINT_DEPT_ID);
      if (!dept?.isOpen) throw badRequest(`${dept?.name ?? "Print"} is closed right now`);
      const { fileName, pages, fileId, instructions: note, ...opts } = line.print;
      const instructions = note?.trim().slice(0, MAX_PRINT_INSTRUCTIONS) || undefined;
      if (!Number.isInteger(pages) || pages < 1 || pages > MAX_PRINT_PAGES) throw badRequest("Page count looks wrong, please check the file");
      if (!Number.isInteger(opts.copies) || opts.copies < 1 || opts.copies > MAX_PRINT_COPIES) throw badRequest("Number of copies looks wrong");
      if (!["bw", "color"].includes(opts.color) || !["single", "double"].includes(opts.sides) || !PRINT_BINDINGS.includes(opts.binding)
        || ![undefined, true, false].includes(opts.laminate) || ![undefined, true, false].includes(opts.passport)) {
        throw badRequest("Print options look wrong");
      }
      // Laminated sheets are handed over loose; passport photos are their own job.
      if (opts.laminate && (opts.binding !== "none" || opts.passport)) throw badRequest("Laminated pages can't be bound");
      if (opts.passport && (pages !== 1 || opts.binding !== "none")) throw badRequest("Passport photo options look wrong");
      if (!fileId) throw badRequest(`Please upload ${fileName} again`);
      const file = ObjectId.isValid(fileId) ? await c.printFileDocs.findOne({ _id: new ObjectId(fileId) }) : null;
      if (!file || file.metadata.userId !== userId || file.metadata.jobId) throw badRequest(`Please upload ${fileName} again`);
      if (file.metadata.pages && pages > file.metadata.pages) throw badRequest(`${fileName} only has ${file.metadata.pages} pages`);
      if ((file.metadata.contentType === "image/jpeg") !== !!opts.passport) {
        throw badRequest(opts.passport ? "Upload a photo for passport photos" : "Upload a PDF to print");
      }
      items.push({
        productId: line.productId.startsWith("print-") ? line.productId : `print-${fileId}`,
        name: `${file.filename} (${describePrint(pages, opts)})`, price: computePrintPrice(pages, opts).total, qty: 1,
        deptId: PRINT_DEPT_ID, print: { fileName: file.filename, pages, fileId, ...opts, ...(instructions && { instructions }) },
      });
      continue;
    }
    if (seen.has(line.productId)) throw badRequest("The same product is in your cart twice, please refresh");
    seen.add(line.productId);
    const p = products.get(line.productId);
    if (!p || !p.isActive) throw badRequest(`${line.name || "An item"} is no longer available`);
    const dept = depts.get(p.departmentId);
    if (!dept?.isOpen) throw badRequest(`${dept?.name ?? "That department"} is closed right now`);
    if (!isService(p) && p.stock < line.qty) throw badRequest(p.stock ? `Only ${p.stock} left of ${p.name}` : `${p.name} is out of stock`);
    items.push({ productId: p._id, name: p.name, price: p.price, qty: line.qty, deptId: p.departmentId });
  }

  const byDept = new Map<string, Item[]>();
  for (const i of items) byDept.set(i.deptId, [...(byDept.get(i.deptId) ?? []), i]);
  const subtotalAll = items.reduce((t, i) => t + i.price * i.qty, 0);
  if (settings.minOrder && subtotalAll < settings.minOrder) throw badRequest(`Minimum order is ₹${settings.minOrder / 100}`);
  const totalAll = subtotalAll + [...byDept.keys()].reduce((t, d) => t + (depts.get(d)?.deliveryFee ?? settings.deliveryFee), 0);
  if (input.paymentMode === "cod" && totalAll > settings.codLimit) throw badRequest(`Cash on delivery is only for orders up to ₹${settings.codLimit / 100}`);

  // Reserve stock; on any shortfall, release what was taken and stop.
  const reserved: Item[] = [];
  for (const i of items) {
    const p = products.get(i.productId);
    if (!p || isService(p)) continue;
    if (!(await reserveStock(c, i.productId, i.qty))) {
      for (const r of reserved) await c.products.updateOne({ _id: r.productId }, { $inc: { stock: r.qty } });
      const now = await c.products.findOne({ _id: i.productId });
      throw badRequest(now?.stock ? `Only ${now.stock} left of ${i.name}` : `${i.name} just sold out`);
    }
    reserved.push(i);
  }

  try {
    const groupId = newId("g");
    const now = nowIso();
    const pending = input.paymentMode !== "cod";
    const status: OrderStatus = pending ? "payment_pending" : "placed";
    const numbers = await nextOrderNumbers(c, byDept.size);
    const orders: Order[] = [...byDept.entries()].map(([deptId, list], n) => {
      const subtotal = list.reduce((t, i) => t + i.price * i.qty, 0);
      const deliveryFee = depts.get(deptId)?.deliveryFee ?? settings.deliveryFee;
      return {
        id: newId("o"), orderNo: numbers[n], groupId, userId, departmentId: deptId,
        items: list.map(({ productId, name, price, qty }) => ({ productId, name, price, qty })),
        subtotal, deliveryFee, total: subtotal + deliveryFee,
        paymentMode: input.paymentMode as PaymentMode, paymentStatus: "pending",
        status, statusHistory: [{ status, at: now }],
        address: { hostel: input.address.hostel, room: input.address.room }, createdAt: now,
        ...(input.scheduledFor && { scheduledFor: new Date(input.scheduledFor).toISOString(), slot: slotRange(input.scheduledFor) }),
      };
    });
    await c.orders.insertMany(orders.map(({ id, ...o }) => ({ _id: id, ...o })));
    for (const r of reserved) await c.stockMovements.insertOne({ _id: newId("sm"), productId: r.productId, change: -r.qty, reason: "order", by: user.name, at: now });

    // Print lines become jobs in the admin print queue.
    const printOrder = orders.find(o => o.departmentId === PRINT_DEPT_ID);
    for (const i of items.filter(x => x.print)) {
      const { fileName, pages, fileId, instructions, ...options } = i.print!;
      const jobId = newId("pj");
      await c.printJobs.insertOne({
        _id: jobId, orderId: printOrder!.id, userId, fileName, pages, options, fileId, ...(instructions && { instructions }),
        price: i.price, status: "queued", createdAt: now,
      } as never);
      await c.printFileDocs.updateOne({ _id: new ObjectId(fileId!) }, { $set: { "metadata.jobId": jobId } });
    }
    return orders;
  } catch (e) {
    for (const r of reserved) await c.products.updateOne({ _id: r.productId }, { $inc: { stock: r.qty } });
    throw e;
  }
}

/**
 * Simulated payment, for local testing: succeeds (or fails when asked, to test the failure
 * screen). Real payments are in payments.ts.
 */
export async function confirmPayment(c: Collections, userId: string, groupId: string, fail: boolean) {
  const group = (await c.orders.find({ groupId, userId }).toArray()).map(o => out(o) as Order);
  if (!group.length) throw new HttpError(404, "Payment not found");
  for (const o of group) {
    if (o.paymentMode === "cod" || o.paymentStatus === "paid" || o.status === "cancelled") continue;
    if (fail) {
      await c.orders.updateOne({ _id: o.id, paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "failed" } });
      continue;
    }
    const res = await c.orders.updateOne(
      { _id: o.id, paymentStatus: { $ne: "paid" }, status: "payment_pending" },
      { $set: { paymentStatus: "paid", status: "placed" }, $push: { statusHistory: { status: "placed", at: nowIso() } } },
    );
    if (!res.modifiedCount) await c.orders.updateOne({ _id: o.id, paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "paid" } });
  }
  return (await c.orders.find({ groupId, userId }).sort({ orderNo: 1 }).toArray()).map(o => out(o) as Order);
}

/** Cancels online orders that were never paid, so their stock goes back on sale. */
export async function expireUnpaidOrders(c: Collections, now = Date.now(), gateway?: Gateway) {
  const cutoff = new Date(now - PAYMENT_WINDOW_MS).toISOString();
  const stale = await c.orders.find({ status: "payment_pending", createdAt: { $lt: cutoff } }).toArray();
  let n = 0;
  for (const doc of stale) {
    try {
      if (doc.gatewayOrderId) {
        // Only once Cashfree won't take the money any more; a last-minute payment is recorded instead.
        if (!gateway) continue;
        const s = await syncPayment(c, gateway, doc.gatewayOrderId);
        if (s && s !== "EXPIRED" && s !== "TERMINATED") continue;
      }
      await applyStatus(c, out(doc) as Order, "cancelled", "system (payment timed out)"); n++;
    } catch { /* changed meanwhile */ }
  }
  return n;
}
