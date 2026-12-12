import express, { Router, type Request } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import type { Feedback, Order, PrintJob, Staff } from "@bit/shared/types";
import { MAX_PRINT_FILE_MB, MAX_PRINT_INSTRUCTIONS, PRINT_DEPT_ID } from "@bit/shared/print";
import { deptScope, requireRole, requireStudent, ROLES } from "../auth";
import { audit, type Ctx } from "../context";
import { newId, out, type Collections } from "../db";
import { badRequest, forbidden, HttpError, notFound, nowIso, parse } from "../http";
import { applyStatus, cancelByStudent, confirmPayment, placeOrders, setEta } from "../orders";
import { groupOrders, sendRefund, startPayment, syncPayment } from "../payments";
import { countPdfPages } from "../pdf";
import { readPrintFile, savePrintFile, sweepUnorderedFiles, uploadsPaused } from "../printFiles";

const STATUSES = ["payment_pending", "placed", "accepted", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"] as const;
const listQuery = z.object({
  status: z.string().optional().transform(s => s?.split(",").filter(Boolean)).pipe(z.array(z.enum(STATUSES)).optional()),
  dept: z.string().optional(),
  q: z.string().optional(),
  userId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
});

/** Which orders a staff member may see at all. */
function scopeFilter(s: Staff): Record<string, unknown> {
  if (s.role === "delivery") return { assignedTo: s.id };
  const scope = deptScope(s);
  return scope ? { departmentId: { $in: scope } } : {};
}

function requireStaffRole(req: Request, roles: readonly Staff["role"][]) {
  if (!req.staff) throw new HttpError(401, "Please log in");
  if (!roles.includes(req.staff.role)) throw forbidden();
}

/** Adds customer name/phone so staff can contact them without access to the Students page. */
async function withCustomer(c: Collections, orders: Order[]) {
  const ids = [...new Set(orders.map(o => o.userId))];
  const users = await c.users.find({ _id: { $in: ids } }, { projection: { name: 1, phone: 1, email: 1 } }).toArray();
  const byId = new Map(users.map(u => [u._id, { name: u.name, phone: u.phone, email: u.email }]));
  return orders.map(o => ({ ...o, customer: byId.get(o.userId) }));
}

const createBody = z.object({
  lines: z.array(z.object({
    productId: z.string().min(1).max(100), name: z.string().max(300).default(""), price: z.number().optional(),
    deptId: z.string().max(40), qty: z.number(), slug: z.string().optional(),
    print: z.object({
      fileName: z.string().max(300), pages: z.number(), fileId: z.string().max(40).optional(),
      color: z.enum(["bw", "color"]), sides: z.enum(["single", "double"]), copies: z.number(), binding: z.enum(["none", "staple", "tape", "spiral"]),
      laminate: z.boolean().optional(), passport: z.boolean().optional(),
      instructions: z.string().trim().max(MAX_PRINT_INSTRUCTIONS, `Keep instructions under ${MAX_PRINT_INSTRUCTIONS} characters`).optional(),
    }).optional(),
  })).min(1, "Your cart is empty").max(100),
  address: z.object({ hostel: z.string().trim().min(1, "Pick your hostel").max(60), room: z.string().trim().min(1, "Enter your room").max(20) }),
  // Cards are paid through the same online (Cashfree) checkout as UPI.
  paymentMode: z.enum(["upi", "cod"], { message: "Pay by UPI / online or cash on delivery" }),
  scheduledFor: z.string().max(40).optional(),
});

const feedbackBody = z.object({
  orderId: z.string().max(60).optional(),
  rating: z.number().int().min(1, "Pick 1 to 5 stars").max(5, "Pick 1 to 5 stars").optional(),
  message: z.string().trim().max(1000, "Keep it under 1000 characters").default(""),
});

export function orderRoutes({ c, config }: Ctx) {
  const r = Router();

  /** Students see their own orders; staff see orders in their scope. */
  async function loadVisible(req: Request, id: string) {
    const filter = req.student ? { userId: req.student.id } : scopeFilter(req.staff!);
    const doc = await c.orders.findOne({ _id: id, ...filter });
    if (!doc) throw notFound("Order");
    return out(doc) as Order;
  }

  // ── Students
  r.get("/me/orders", requireStudent, async (req, res) => {
    const docs = await c.orders.find({ userId: req.student!.id }).sort({ createdAt: -1 }).limit(200).toArray();
    res.json(docs.map(d => out(d) as Order));
  });

  r.post("/orders", requireStudent, async (req, res) => {
    const input = parse(createBody, req.body);
    if (input.paymentMode !== "cod" && config.payments !== "simulated" && config.payments !== "cashfree") throw badRequest("Online payment isn't available yet. Please choose cash on delivery.");
    const orders = await placeOrders(c, req.student!.id, input as never);
    res.status(201).json(orders);
  });

  /** Cashfree reports a payment. It's only a nudge to ask Cashfree; the contents aren't trusted. */
  r.post("/payments/cashfree/webhook", async (req, res) => {
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!config.gateway) throw new HttpError(503, "Payments aren't set up");
    if (!raw || !config.gateway.verifyWebhook(raw, String(req.headers["x-webhook-timestamp"] ?? ""), String(req.headers["x-webhook-signature"] ?? ""))) {
      throw new HttpError(401, "Bad signature");
    }
    const id = (req.body as { data?: { order?: { order_id?: unknown } } } | undefined)?.data?.order?.order_id;
    if (typeof id === "string" && await c.orders.findOne({ gatewayOrderId: id })) await syncPayment(c, config.gateway, id);
    res.json({ ok: true });
  });

  r.post("/payments/:groupId/start", requireStudent, async (req, res) => {
    if (config.payments === "simulated") return res.json({ kind: "simulated" });
    if (config.payments !== "cashfree" || !config.gateway) throw new HttpError(501, "Online payment isn't set up yet. Please choose cash on delivery.");
    res.json(await startPayment(c, config.gateway, req.student!.id, req.params.groupId as string));
  });

  /** Is it paid now? With Cashfree this asks them; the browser's word is never taken. */
  r.post("/payments/:groupId/confirm", requireStudent, async (req, res) => {
    const { fail } = parse(z.object({ fail: z.boolean().optional() }), req.body ?? {});
    const groupId = req.params.groupId as string;
    const mine = await groupOrders(c, req.student!.id, groupId);
    if (!mine.length) throw notFound("Payment");
    if (config.payments !== "simulated" || mine.some(o => o.gatewayOrderId)) {
      if (config.gateway && mine.some(o => o.gatewayOrderId)) await syncPayment(c, config.gateway, groupId);
      return res.json(await groupOrders(c, req.student!.id, groupId));
    }
    // Simulated gateway: a short pause like a real UPI confirmation.
    await new Promise(r => setTimeout(r, config.paymentDelayMs ?? 1500));
    res.json(await confirmPayment(c, req.student!.id, groupId, !!fail));
  });

  r.get("/orders/group/:groupId", async (req, res) => {
    if (!req.student && !req.staff) throw new HttpError(401, "Please log in");
    const filter = req.student ? { userId: req.student.id } : scopeFilter(req.staff!);
    const docs = await c.orders.find({ groupId: req.params.groupId as string, ...filter }).sort({ orderNo: 1 }).toArray();
    if (!docs.length) throw notFound("Order");
    res.json(docs.map(d => out(d) as Order));
  });

  /** Students upload the PDF (or passport photo JPEG) first; the order then refers to it by fileId. */
  r.post("/print-files", requireStudent,
    // Checked before reading the body, so a full database doesn't take in another 10 MB.
    async (req, _res, next) => {
      if (await uploadsPaused(c, Number(req.headers["content-length"]) || 0, config.storageLimitMb)) {
        await sweepUnorderedFiles(c);
        if (await uploadsPaused(c, Number(req.headers["content-length"]) || 0, config.storageLimitMb)) {
          throw new HttpError(507, "Print uploads are paused for a while because storage is nearly full. Please try again later.");
        }
      }
      next();
    },
    express.raw({ type: ["application/pdf", "image/jpeg"], limit: `${MAX_PRINT_FILE_MB}mb` }),
    async (req, res) => {
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || !body.length) throw badRequest("Upload a PDF file");
      const isPhoto = req.headers["content-type"] === "image/jpeg";
      // Checked by content, not just the header: JPEGs start FF D8 FF.
      if (isPhoto && !(body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)) throw badRequest("This doesn't look like a photo");
      const pages = isPhoto ? 1 : countPdfPages(body);
      if (pages < 0) throw badRequest("This doesn't look like a PDF file");
      const fallback = isPhoto ? "photo.jpg" : "document.pdf";
      const raw = String(req.headers["x-file-name"] ?? fallback);
      let fileName = fallback;
      try { fileName = decodeURIComponent(raw); } catch { /* keep default */ }
      fileName = fileName.replace(/[\\/\r\n"]/g, "_").slice(0, 200) || fallback;
      const { fileId } = await savePrintFile(c, req.student!.id, fileName, body, pages, isPhoto ? "image/jpeg" : "application/pdf");
      res.status(201).json({ fileId, pages });
    });

  // ── Staff
  r.get("/orders", requireRole(ROLES.ALL), async (req, res) => {
    const q = parse(listQuery, req.query);
    const filter: Record<string, unknown> = { ...scopeFilter(req.staff!) };
    if (q.status?.length) filter.status = { $in: q.status };
    if (q.dept) {
      if (filter.departmentId && !deptScope(req.staff!)!.includes(q.dept)) filter.departmentId = "__none__";
      else filter.departmentId = q.dept;
    }
    if (q.userId) filter.userId = q.userId;
    const needle = q.q?.trim();
    if (needle) filter.orderNo = { $regex: needle.replace(/[^a-z0-9]/gi, ""), $options: "i" };
    const docs = await c.orders.find(filter).sort({ createdAt: -1 }).limit(q.limit).toArray();
    res.json(await withCustomer(c, docs.map(d => out(d) as Order)));
  });

  r.get("/orders/:id", async (req, res) => {
    if (req.student) return res.json(await loadVisible(req, req.params.id as string));
    requireStaffRole(req, ROLES.ALL);
    const [o] = await withCustomer(c, [await loadVisible(req, req.params.id as string)]);
    res.json(o);
  });

  r.patch("/orders/:id/status", async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(STATUSES) }), req.body);
    if (req.student) {
      if (status !== "cancelled") throw forbidden("You can only cancel your order");
      const o = await loadVisible(req, req.params.id as string);
      return res.json(await cancelByStudent(c, o, req.student.name, config.gateway));
    }
    requireStaffRole(req, ROLES.ALL);
    const o = await loadVisible(req, req.params.id as string);
    // Delivery staff can only pick up and hand over their own orders.
    if (req.staff!.role === "delivery" && !["out_for_delivery", "delivered"].includes(status)) {
      throw forbidden("Delivery staff can only mark orders picked up or delivered");
    }
    const after = await applyStatus(c, o, status, req.staff!.name, config.gateway);
    await audit(c, req.staff, "order.status", o.orderNo, { status: o.status }, { status });
    res.json((await withCustomer(c, [after]))[0]);
  });

  r.post("/orders/:id/refund", requireRole(ROLES.MGMT), async (req, res) => {
    const o = await loadVisible(req, req.params.id as string);
    if (o.paymentStatus !== "paid") throw badRequest("Only paid orders can be refunded");
    if (o.paymentMode === "cod" && o.status !== "delivered") throw badRequest("Cash orders can only be refunded after delivery");
    const after = await c.orders.findOneAndUpdate({ _id: o.id, paymentStatus: "paid" }, { $set: { paymentStatus: "refunded", ...(o.gatewayOrderId && { refund: "pending" as const }) } }, { returnDocument: "after" });
    if (!after) throw badRequest("Someone else just updated this order, please refresh");
    await sendRefund(c, config.gateway, o.id);
    await audit(c, req.staff, "payment.refund", o.orderNo, { paymentStatus: "paid" }, { paymentStatus: "refunded" });
    res.json((await withCustomer(c, [await loadVisible(req, o.id)]))[0]);
  });

  /** Staff set how long until the order reaches the student. */
  r.patch("/orders/:id/eta", requireRole(ROLES.OPS), async (req, res) => {
    const { minutes } = parse(z.object({ minutes: z.number().int().min(1, "At least 1 minute").max(48 * 60, "At most 2 days") }), req.body);
    const o = await loadVisible(req, req.params.id as string);
    const after = await setEta(c, o, minutes);
    await audit(c, req.staff, "order.eta", o.orderNo, { etaAt: o.etaAt ?? null }, { etaAt: after.etaAt });
    res.json((await withCustomer(c, [after]))[0]);
  });

  /** Assign a rider, or (staffId = your own id) take the delivery yourself. */
  r.post("/orders/:id/assign", requireRole(ROLES.OPS), async (req, res) => {
    const { staffId } = parse(z.object({ staffId: z.string().min(1) }), req.body);
    const o = await loadVisible(req, req.params.id as string);
    if (["delivered", "cancelled", "payment_pending"].includes(o.status)) throw badRequest(`Can't assign an order that is ${o.status.replace(/_/g, " ")}`);
    const self = staffId === req.staff!.id;
    const rider = await c.staff.findOne(self ? { _id: staffId, isActive: true } : { _id: staffId, role: "delivery", isActive: true });
    if (!rider) throw badRequest("Pick an active delivery person");
    await c.orders.updateOne({ _id: o.id }, { $set: { assignedTo: staffId } });
    let after: Order = { ...o, assignedTo: staffId };
    if (o.status === "ready") after = await applyStatus(c, after, "out_for_delivery", req.staff!.name);
    await audit(c, req.staff, "delivery.assign", o.orderNo, { assignedTo: o.assignedTo ?? null }, { assignedTo: rider.name });
    res.json((await withCustomer(c, [after]))[0]);
  });

  // ── Feedback: students rate a delivered order or write about the shop; managers read it.
  r.post("/feedback", requireStudent, async (req, res) => {
    const input = parse(feedbackBody, req.body);
    const userId = req.student!.id;
    let order: Order | undefined;
    if (input.orderId) {
      order = await loadVisible(req, input.orderId);
      if (order.status !== "delivered") throw badRequest("You can rate an order once it's delivered");
      if (order.feedback) throw badRequest("You've already rated this order");
      if (!input.rating) throw badRequest("Pick 1 to 5 stars");
    } else if (input.message.length < 3) throw badRequest("Write a few words");
    // A student can't flood the inbox: at most 10 notes a day.
    const today = await c.feedback.countDocuments({ userId, at: { $gte: new Date(Date.now() - 86_400_000).toISOString() } });
    if (today >= 10) throw new HttpError(429, "Thanks! You've sent a lot of feedback today, please try again tomorrow.");
    const at = nowIso();
    const doc = {
      _id: newId("f"), at, userId, message: input.message,
      ...(input.rating && { rating: input.rating }),
      ...(order && { orderId: order.id, orderNo: order.orderNo }),
    };
    try {
      await c.feedback.insertOne(doc);
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw badRequest("You've already rated this order");
      throw e;
    }
    if (order) await c.orders.updateOne({ _id: order.id }, { $set: { feedback: { rating: input.rating!, ...(input.message && { comment: input.message }), at } } });
    res.status(201).json(out(doc) satisfies Feedback);
  });

  r.get("/feedback", requireRole(ROLES.MGMT), async (_req, res) => {
    const list = (await c.feedback.find().sort({ at: -1 }).limit(500).toArray()).map(d => out(d) as Feedback);
    const users = await c.users.find({ _id: { $in: [...new Set(list.map(f => f.userId))] } }, { projection: { name: 1, phone: 1 } }).toArray();
    const byId = new Map(users.map(u => [u._id, { name: u.name, phone: u.phone }]));
    res.json(list.map(f => ({ ...f, customer: byId.get(f.userId) })));
  });

  // ── Print jobs (belong to the Print department)
  const printAccess = (s: Staff) => { if (deptScope(s) && !deptScope(s)!.includes(PRINT_DEPT_ID)) throw forbidden("Print jobs belong to the Print department"); };

  r.get("/print-jobs", requireRole(ROLES.OPS), async (req, res) => {
    printAccess(req.staff!);
    const jobs = await c.printJobs.find().sort({ createdAt: -1 }).limit(500).toArray();
    const orders = await c.orders.find({ _id: { $in: jobs.map(j => j.orderId) } }, { projection: { orderNo: 1, status: 1 } }).toArray();
    const byId = new Map(orders.map(o => [o._id, o]));
    res.json(jobs.map(j => ({ ...out(j), orderNo: byId.get(j.orderId)?.orderNo, orderStatus: byId.get(j.orderId)?.status })));
  });

  /** The student's PDF or photo, while the order is open (deleted after delivery or cancellation). */
  r.get("/print-jobs/:id/file", requireRole(ROLES.OPS), async (req, res) => {
    printAccess(req.staff!);
    const j = await c.printJobs.findOne({ _id: req.params.id as string }) as (PrintJob & { _id: string }) | null;
    if (!j) throw notFound("Print job");
    const file = j.fileId && ObjectId.isValid(j.fileId) ? await c.printFileDocs.findOne({ _id: new ObjectId(j.fileId) }) : null;
    if (!file) throw new HttpError(410, "The file is no longer available (it's deleted after delivery, cancellation or a storage cleanup)");
    const { stream, size } = readPrintFile(c, file);
    res.setHeader("Content-Type", file.metadata.contentType || "application/pdf");
    res.setHeader("Content-Length", String(size));
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    await new Promise<void>((resolve, reject) => stream.on("error", reject).on("end", () => resolve()).pipe(res));
  });

  const PRINT_FLOW: PrintJob["status"][] = ["queued", "printing", "printed"];
  r.patch("/print-jobs/:id", requireRole(ROLES.OPS), async (req, res) => {
    printAccess(req.staff!);
    const { status } = parse(z.object({ status: z.enum(["queued", "printing", "printed"]) }), req.body);
    const j = await c.printJobs.findOne({ _id: req.params.id as string });
    if (!j) throw notFound("Print job");
    if (PRINT_FLOW.indexOf(status) <= PRINT_FLOW.indexOf(j.status)) throw badRequest(`Job is already ${j.status}`);
    const after = await c.printJobs.findOneAndUpdate({ _id: j._id }, { $set: { status } }, { returnDocument: "after" });
    await audit(c, req.staff, "print.status", j.fileName, { status: j.status }, { status });
    res.json(out(after!));
  });

  return r;
}

