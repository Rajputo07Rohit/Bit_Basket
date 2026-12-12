import { Router } from "express";
import { z } from "zod";
import type { DashboardStats, DayStat, DeptSlug, Order, Settings, Staff } from "@bit/shared/types";
import { ACTIVE_STATUSES, isService } from "@bit/shared/constants";
import { requireRole, ROLES, toStaff } from "../auth";
import { audit, type Ctx } from "../context";
import { newId, out } from "../db";
import { badRequest, notFound, parse, ymd } from "../http";
import { newPasswordFields, passwordRule } from "../passwords";
import { cleanupPrintFiles, storageReport } from "../printFiles";
import { readSettings as readStoreSettings } from "../orders";

const ROLE_ENUM = z.enum(["super_admin", "manager", "dept_staff", "delivery"]);

const staffBody = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  role: ROLE_ENUM,
  departmentIds: z.array(z.string()).max(20),
  phone: z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit phone number"),
  isActive: z.boolean(),
  /** Required for a new account; on an edit, set only to reset it. */
  password: passwordRule.optional(),
});

const settingsBody = z.object({
  deliveryFee: z.number().int().min(0).max(100_000),
  minOrder: z.number().int().min(0).max(10_000_000),
  codLimit: z.number().int().min(0).max(10_000_000),
  announcement: z.string().trim().max(300),
  etaMinutes: z.number().int().min(1).max(240),
  storeMode: z.enum(["open", "rush", "closed"]),
  rushExtraMinutes: z.number().int().min(0).max(240),
}).partial().strict();

const DEPT_SLUGS: DeptSlug[] = ["print", "stationery", "hostel", "food"];
const emptyByDept = () => Object.fromEntries(DEPT_SLUGS.map(s => [s, { revenue: 0, orders: 0 }])) as DayStat["byDept"];
const shiftDay = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00+05:30`); d.setDate(d.getDate() + days); return ymd(d);
};
const SETTINGS_ID = "global";

export function adminRoutes({ c, config }: Ctx) {
  const r = Router();

  // ── Students
  r.get("/users", requireRole(ROLES.MGMT), async (req, res) => {
    const n = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const re = { $regex: n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const filter = n ? { $or: [{ name: re }, { phone: re }, { rollNo: re }, { email: re }] } : {};
    const users = (await c.users.find(filter).sort({ name: 1 }).toArray()).map(out);
    // Order counts and spend, so the Students page doesn't have to pull every order.
    const agg = await c.orders.aggregate<{ _id: string; orders: number; spent: number }>([
      { $match: { userId: { $in: users.map(u => u.id) }, status: { $nin: ["cancelled", "payment_pending"] } } },
      { $group: { _id: "$userId", orders: { $sum: 1 }, spent: { $sum: "$total" } } },
    ]).toArray();
    const byId = new Map(agg.map(a => [a._id, a]));
    res.json(users.map(u => ({ ...u, orderCount: byId.get(u.id)?.orders ?? 0, totalSpent: byId.get(u.id)?.spent ?? 0 })));
  });

  r.patch("/users/:id/cod", requireRole(ROLES.MGMT), async (req, res) => {
    const { blocked } = parse(z.object({ blocked: z.boolean() }), req.body);
    const u = await c.users.findOne({ _id: req.params.id as string });
    if (!u) throw notFound("Student");
    const after = await c.users.findOneAndUpdate({ _id: u._id }, { $set: { codBlocked: blocked } }, { returnDocument: "after" });
    await audit(c, req.staff, "student.cod", u.phone || u.email || u._id, { codBlocked: !!u.codBlocked }, { codBlocked: blocked });
    res.json(out(after!));
  });

  // ── Staff. Everyone in operations can list staff (to assign deliveries); only super admins edit.
  r.get("/staff", requireRole(ROLES.OPS), async (_req, res) => {
    const list = await c.staff.find().sort({ name: 1 }).toArray();
    res.json(list.map(toStaff));
  });

  /**
   * Removes a staff account. Their sessions stop working at once (every request re-checks the
   * account). Past orders and audit entries keep their history.
   */
  r.delete("/staff/:id", requireRole(ROLES.SUPER), async (req, res) => {
    const id = req.params.id as string;
    if (id === req.staff!.id) throw badRequest("You can't delete your own account");
    const s = await c.staff.findOne({ _id: id });
    if (!s) throw notFound("Staff member");
    if (s.role === "super_admin" && s.isActive) {
      const others = await c.staff.countDocuments({ role: "super_admin", isActive: true, _id: { $ne: id } });
      if (!others) throw badRequest("There must be at least one active super admin");
    }
    const carrying = await c.orders.countDocuments({ assignedTo: id, status: { $in: ["ready", "out_for_delivery"] } });
    if (carrying) throw badRequest(`${s.name} still has ${carrying} order${carrying > 1 ? "s" : ""} to deliver. Reassign ${carrying > 1 ? "them" : "it"} first.`);
    await c.staff.deleteOne({ _id: id });
    await audit(c, req.staff, "staff.delete", s.email, { name: s.name, role: s.role, departmentIds: s.departmentIds, isActive: s.isActive }, undefined);
    res.status(204).end();
  });

  r.post("/staff", requireRole(ROLES.SUPER), async (req, res) => {
    const { id, password, ...input } = parse(staffBody, req.body);
    if (input.role === "dept_staff" && !input.departmentIds.length) throw badRequest("Pick at least one department for department staff");
    const known = await c.departments.countDocuments({ _id: { $in: input.departmentIds } });
    if (known !== input.departmentIds.length) throw badRequest("Unknown department");

    if (id) {
      const before = await c.staff.findOne({ _id: id });
      if (!before) throw notFound("Staff member");
      // Don't let the last active super admin lock everyone out.
      if (before.role === "super_admin" && (input.role !== "super_admin" || !input.isActive)) {
        const others = await c.staff.countDocuments({ role: "super_admin", isActive: true, _id: { $ne: id } });
        if (!others) throw badRequest("There must be at least one active super admin");
      }
      // A new password also clears a lockout and logs them out everywhere.
      const set = password ? { ...input, ...await newPasswordFields(password) } : input;
      const after = await c.staff.findOneAndUpdate({ _id: id },
        password ? { $set: set, $unset: { loginFails: "", lockedUntil: "" } } : { $set: set }, { returnDocument: "after" });
      // The audit page shows only fields that changed. The password itself is never logged.
      await audit(c, req.staff, "staff.update", input.email,
        { email: before.email, role: before.role, departmentIds: before.departmentIds, isActive: before.isActive },
        { email: input.email, role: input.role, departmentIds: input.departmentIds, isActive: input.isActive });
      if (password) await audit(c, req.staff, "staff.password", input.email);
      return res.json(toStaff(after!) satisfies Staff);
    }
    if (!password) throw badRequest("Set a password for the new staff member");
    const doc = { _id: newId("s"), ...input, ...await newPasswordFields(password) };
    await c.staff.insertOne(doc);
    await audit(c, req.staff, "staff.create", input.email, undefined, { role: input.role, departmentIds: input.departmentIds });
    res.status(201).json(toStaff(doc) satisfies Staff);
  });

  // ── Settings: everyone logged in can read (fees show on order screens); super admins change them.
  const readSettings = (): Promise<Settings> => readStoreSettings(c);
  r.get("/settings", async (_req, res) => { res.json({ ...(await readSettings()), onlinePayments: config.payments === "simulated" || config.payments === "cashfree" }); });
  r.put("/settings", requireRole(ROLES.SUPER), async (req, res) => {
    const patch = parse(settingsBody, req.body);
    const before = await readSettings();
    const after = { ...before, ...patch };
    await c.settings.updateOne({ _id: SETTINGS_ID }, { $set: after }, { upsert: true });
    // One delivery fee for the whole shop: saving it sets what every department charges from now on
    // (a department can still be changed on its own afterwards). Applied even when the value is
    // unchanged, so saving again fixes departments that drifted from it.
    if (patch.deliveryFee !== undefined) {
      await c.departments.updateMany({}, { $set: { deliveryFee: patch.deliveryFee } });
    }
    await audit(c, req.staff, "settings.update", "settings", before, after);
    res.json(after);
  });

  // ── Reports
  /** Real order totals per day where we have orders; seeded history fills older days. */
  async function dayStats(from: string, to: string): Promise<DayStat[]> {
    const depts = await c.departments.find().toArray();
    const slugOf = new Map(depts.map(d => [d._id, d.slug]));
    const start = new Date(`${from}T00:00:00+05:30`).toISOString();
    const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
    const orders = await c.orders.find(
      { createdAt: { $gte: start, $lt: end }, status: { $nin: ["cancelled", "payment_pending"] } },
      { projection: { createdAt: 1, departmentId: 1, total: 1 } },
    ).toArray();
    const days = new Map<string, DayStat["byDept"]>();
    for (const o of orders) {
      const date = ymd(o.createdAt);
      const slug = slugOf.get(o.departmentId);
      if (!slug) continue;
      const day = days.get(date) ?? emptyByDept();
      day[slug].revenue += o.total; day[slug].orders += 1;
      days.set(date, day);
    }
    const history = await c.dailyStats.find({ _id: { $gte: from, $lte: to } }).toArray();
    for (const h of history) if (!days.has(h._id)) days.set(h._id, h.byDept);
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, byDept]) => ({ date, byDept }));
  }

  r.get("/stats", requireRole(ROLES.MGMT), async (req, res) => {
    const to = typeof req.query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : ymd(new Date());
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 366);
    res.json(await dayStats(shiftDay(to, -(days - 1)), to));
  });

  r.get("/dashboard", requireRole(ROLES.MGMT), async (req, res) => {
    const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : ymd(new Date());
    const yest = shiftDay(date, -1);
    const dayOrders = async (d: string) => (await c.orders.find({
      createdAt: { $gte: new Date(`${d}T00:00:00+05:30`).toISOString(), $lt: new Date(new Date(`${d}T00:00:00+05:30`).getTime() + 86_400_000).toISOString() },
      status: { $ne: "payment_pending" },
    }).toArray()).map(o => out(o) as Order);
    const summarise = (list: Order[]) => {
      const valid = list.filter(o => o.status !== "cancelled");
      const revenue = valid.reduce((t, o) => t + o.total, 0);
      return { revenue, orders: valid.length, pending: list.filter(o => ACTIVE_STATUSES.includes(o.status)).length, aov: valid.length ? Math.round(revenue / valid.length) : 0 };
    };
    const today = summarise(await dayOrders(date));
    const before = summarise(await dayOrders(yest));
    const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
    const series = await dayStats(shiftDay(date, -6), date);
    const byDate = new Map(series.map(s => [s.date, s.byDept]));
    const revenueByDept = Array.from({ length: 7 }, (_, i) => {
      const d = shiftDay(date, i - 6);
      const b = byDate.get(d) ?? emptyByDept();
      return { date: d, print: b.print.revenue, stationery: b.stationery.revenue, hostel: b.hostel.revenue, food: b.food.revenue };
    });
    const lowStock = (await c.products.find({ isActive: true, $expr: { $lte: ["$stock", "$lowStockAt"] } }).toArray())
      .map(out).filter(p => !isService(p));
    const recentOrders = (await c.orders.find({ status: { $ne: "payment_pending" } }).sort({ createdAt: -1 }).limit(8).toArray()).map(out);
    const stats: DashboardStats = {
      ...today,
      change: { revenue: pct(today.revenue, before.revenue), orders: pct(today.orders, before.orders), pending: pct(today.pending, before.pending), aov: pct(today.aov, before.aov) },
      revenueByDept, lowStock, recentOrders: recentOrders as Order[],
    };
    res.json(stats);
  });

  // ── Storage: super admins and managers can see usage and delete print files no longer needed.
  r.get("/storage", requireRole(ROLES.MGMT), async (_req, res) => {
    res.json(await storageReport(c, config.storageLimitMb));
  });

  r.post("/storage/cleanup", requireRole(ROLES.MGMT), async (req, res) => {
    const result = await cleanupPrintFiles(c);
    await audit(c, req.staff, "storage.cleanup", "print files", undefined, { deleted: result.deleted, freedMB: +(result.freedBytes / 1024 / 1024).toFixed(1) });
    res.json(result);
  });

  // ── Audit log
  r.get("/audit", requireRole(ROLES.SUPER), async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 2000);
    res.json((await c.auditLog.find().sort({ at: -1 }).limit(limit).toArray()).map(out));
  });

  return r;
}
