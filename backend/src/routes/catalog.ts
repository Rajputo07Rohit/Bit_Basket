import { Router } from "express";
import { z } from "zod";
import type { Product } from "@bit/shared/types";
import { isService } from "@bit/shared/constants";
import { assertDeptAccess, deptScope, requireRole, ROLES } from "../auth";
import { audit, type Ctx } from "../context";
import { readSettings, rushMinutes } from "../orders";
import { newId, out } from "../db";
import { badRequest, HttpError, notFound, nowIso, parse } from "../http";
import { signUpload } from "../cloudinary";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const paise = z.number().int().min(0);

const deptPatch = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.string().trim().min(1).max(40),
  isOpen: z.boolean(),
  opensAt: hhmm, closesAt: hhmm,
  etaMinutes: z.number().int().min(1).max(600),
  deliveryFee: paise,
}).partial().strict();

const productBody = z.object({
  id: z.string().optional(),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes"),
  name: z.string().trim().min(2).max(120),
  departmentId: z.string().min(1),
  price: paise, mrp: paise,
  stock: z.number().int().min(0), lowStockAt: z.number().int().min(0),
  unit: z.string().trim().min(1).max(40),
  image: z.string().trim().max(500).default(""),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).default([]),
  isActive: z.boolean(),
}).refine(p => p.mrp >= p.price, { message: "MRP can't be lower than the price", path: ["mrp"] });

const productQuery = z.object({
  dept: z.string().optional(), q: z.string().optional(),
  includeInactive: z.enum(["true", "false"]).optional(),
  goodsOnly: z.enum(["true", "false"]).optional(),
});

const stockBody = z.object({
  change: z.number().int().refine(n => n !== 0, "Change can't be zero"),
  reason: z.enum(["restock", "damaged", "correction"]),
});

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function catalogRoutes({ c, config }: Ctx) {
  const r = Router();

  // ── Departments (read is public: the storefront needs it too)
  // Students see the store switch applied: closed turns every department off, rush adds minutes.
  // Staff see the departments as saved, so editing one doesn't pick up the store-wide state.
  r.get("/departments", async (req, res) => {
    const depts = (await c.departments.find().sort({ _id: 1 }).toArray()).map(out);
    if (req.staff) return void res.json(depts);
    const s = await readSettings(c);
    const extra = rushMinutes(s);
    res.json(depts.map(d => s.storeMode === "closed" ? { ...d, isOpen: false, storeClosed: true } : { ...d, etaMinutes: d.etaMinutes + extra }));
  });

  r.patch("/departments/:id", requireRole(ROLES.MGMT), async (req, res) => {
    const patch = parse(deptPatch, req.body);
    const before = await c.departments.findOne({ _id: req.params.id });
    if (!before) throw notFound("Department");
    const after = await c.departments.findOneAndUpdate({ _id: req.params.id }, { $set: patch }, { returnDocument: "after" });
    await audit(c, req.staff, "department.update", after!.name, out(before), out(after!));
    res.json(out(after!));
  });

  // ── Products. Public callers only see active products; staff may ask for inactive ones.
  r.get("/products", async (req, res) => {
    const q = parse(productQuery, req.query);
    const filter: Record<string, unknown> = {};
    if (!(q.includeInactive === "true" && req.staff)) filter.isActive = true;
    if (q.dept) {
      const d = await c.departments.findOne({ $or: [{ _id: q.dept }, { slug: q.dept as never }] });
      filter.departmentId = d?._id ?? "__none__";
    }
    if (q.goodsOnly === "true") filter.stock = { $lt: 9999 };
    const needle = q.q?.trim().toLowerCase();
    if (needle) filter.$or = [{ name: { $regex: escapeRe(needle), $options: "i" } }, { tags: { $regex: escapeRe(needle) } }];
    res.json((await c.products.find(filter).sort({ departmentId: 1, name: 1 }).toArray()).map(out));
  });

  r.get("/products/:idOrSlug", async (req, res) => {
    const p = await c.products.findOne({ $or: [{ _id: req.params.idOrSlug }, { slug: req.params.idOrSlug }] });
    if (!p || (!p.isActive && !req.staff)) throw notFound("Product");
    res.json(out(p));
  });

  /** Signs one product-photo upload; the browser then sends the photo straight to Cloudinary. */
  r.post("/product-images/sign", requireRole(ROLES.OPS), (_req, res) => {
    if (!config.cloudinary) throw new HttpError(503, "Photo upload isn't set up yet (CLOUDINARY_URL is missing on the server).");
    res.json(signUpload(config.cloudinary));
  });

  r.post("/products", requireRole(ROLES.OPS), async (req, res) => {
    const { id, ...input } = parse(productBody, req.body);
    if (!(await c.departments.findOne({ _id: input.departmentId }))) throw badRequest("Pick a valid department");
    assertDeptAccess(req.staff!, input.departmentId);
    if (await c.products.findOne({ slug: input.slug, _id: { $ne: id ?? "" } })) throw new HttpError(409, "Slug already in use");

    if (id) {
      const before = await c.products.findOne({ _id: id });
      if (!before) throw notFound("Product");
      assertDeptAccess(req.staff!, before.departmentId); // can't move a product out of someone else's department either
      await c.products.replaceOne({ _id: id }, input);
      await audit(c, req.staff, "product.update", input.name, out(before), { id, ...input });
      return res.json({ id, ...input } satisfies Product);
    }
    const _id = newId("p");
    await c.products.insertOne({ _id, ...input });
    await audit(c, req.staff, "product.create", input.name, undefined, { id: _id, ...input });
    res.status(201).json({ id: _id, ...input } satisfies Product);
  });

  /**
   * "Delete" archives the product. With ?permanent=true (managers and super admins) it's removed
   * for good, with its stock history. Old orders keep their own copy of the name and price.
   */
  r.delete("/products/:id", requireRole(ROLES.OPS), async (req, res) => {
    const p = await c.products.findOne({ _id: req.params.id });
    if (!p) throw notFound("Product");
    assertDeptAccess(req.staff!, p.departmentId);
    if (req.query.permanent === "true") {
      if (!(ROLES.MGMT as readonly string[]).includes(req.staff!.role)) throw new HttpError(403, "Only managers can delete products permanently. Archive it instead.");
      await c.products.deleteOne({ _id: p._id });
      await c.stockMovements.deleteMany({ productId: p._id });
      await audit(c, req.staff, "product.purge", p.name, out(p), undefined);
      return res.status(204).end();
    }
    await c.products.updateOne({ _id: p._id }, { $set: { isActive: false } });
    await audit(c, req.staff, "product.delete", p.name, { isActive: p.isActive }, { isActive: false });
    res.status(204).end();
  });

  // ── Stock
  r.post("/products/:id/stock", requireRole(ROLES.OPS), async (req, res) => {
    const { change, reason } = parse(stockBody, req.body);
    const p = await c.products.findOne({ _id: req.params.id });
    if (!p) throw notFound("Product");
    assertDeptAccess(req.staff!, p.departmentId);
    if (isService(p)) throw badRequest("Services don't have stock");
    const stock = Math.max(0, p.stock + change);
    const after = await c.products.findOneAndUpdate({ _id: p._id }, { $set: { stock } }, { returnDocument: "after" });
    await c.stockMovements.insertOne({ _id: newId("sm"), productId: p._id, change, reason, by: req.staff!.name, at: nowIso() });
    await audit(c, req.staff, "stock.adjust", p.name, { stock: p.stock }, { stock, reason });
    res.json(out(after!));
  });

  r.get("/stock-movements", requireRole(ROLES.OPS), async (req, res) => {
    const productId = typeof req.query.productId === "string" ? req.query.productId : undefined;
    const filter: Record<string, unknown> = productId ? { productId } : {};
    const scope = deptScope(req.staff!);
    if (scope) {
      const ids = await c.products.find({ departmentId: { $in: scope } }, { projection: { _id: 1 } }).map(p => p._id).toArray();
      filter.productId = productId ? (ids.includes(productId) ? productId : "__none__") : { $in: ids };
    }
    res.json((await c.stockMovements.find(filter).sort({ at: -1 }).limit(500).toArray()).map(out));
  });

  return r;
}
