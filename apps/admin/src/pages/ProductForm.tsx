import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Archive, Trash2 } from "lucide-react";
import { api, isService, SERVICE_STOCK, toPaise, toRupees, type Product } from "@bit/shared";
import { Button, Card, ConfirmDialog, Input, Select, buttonClass } from "@bit/ui";
import { PageHeader, QueryView } from "../components/common";
import { PhotoField } from "../components/PhotoField";
import { useAction, useDepartments, useMe, useMyDeptFilter } from "../hooks";

const schema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes"),
  departmentId: z.string().min(1, "Pick a department"),
  price: z.coerce.number<number>().min(0, "Can't be negative"),
  mrp: z.coerce.number<number>().min(0, "Can't be negative"),
  service: z.boolean(),
  stock: z.coerce.number<number>().int("Whole number").min(0),
  lowStockAt: z.coerce.number<number>().int("Whole number").min(0),
  unit: z.string().trim().min(1, "e.g. 1 pc, 500 g"),
  image: z.string().trim(),
  tags: z.string(),
  isActive: z.boolean(),
}).refine(v => v.mrp >= v.price, { message: "MRP can't be lower than the price", path: ["mrp"] });
type Form = z.infer<typeof schema>;

const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const toForm = (p?: Product): Form => ({
  name: p?.name ?? "", slug: p?.slug ?? "", departmentId: p?.departmentId ?? "",
  price: p ? toRupees(p.price) : 0, mrp: p ? toRupees(p.mrp) : 0,
  service: p ? isService(p) : false, stock: p && !isService(p) ? p.stock : 0, lowStockAt: p?.lowStockAt ?? 5,
  unit: p?.unit ?? "1 pc", image: p?.image ?? "", tags: p?.tags.join(", ") ?? "", isActive: p?.isActive ?? true,
});

export default function ProductForm() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ["products", "one", id], queryFn: () => api.getProduct(id!), enabled: !!id });
  if (!id) return <Editor />;
  return <QueryView query={q} title="Couldn't load this product">{p => <Editor product={p} />}</QueryView>;
}

function Editor({ product }: { product?: Product }) {
  const navigate = useNavigate();
  const mine = useMyDeptFilter();
  const depts = (useDepartments().data ?? []).filter(d => mine(d.id));
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const me = useMe();
  const canPurge = me.role === "super_admin" || me.role === "manager";
  const { register, handleSubmit, watch, setValue, formState: { errors, dirtyFields } } =
    useForm<Form>({ resolver: zodResolver(schema), defaultValues: toForm(product) });

  // Suggest a slug from the name for new products until the slug is edited by hand.
  const name = watch("name");
  useEffect(() => { if (!product && !dirtyFields.slug) setValue("slug", slugify(name)); }, [name, product, dirtyFields.slug, setValue]);
  const service = watch("service");

  const save = useAction((v: Form) => api.saveProduct({
    id: product?.id, name: v.name, slug: v.slug, departmentId: v.departmentId,
    price: toPaise(v.price), mrp: toPaise(v.mrp),
    // Product stock changes go through Inventory so they're logged; the form only sets it for new products.
    stock: v.service ? SERVICE_STOCK : product && !isService(product) ? product.stock : v.stock,
    lowStockAt: v.service ? 0 : v.lowStockAt, unit: v.unit, image: v.image,
    tags: v.tags.split(",").map(t => t.trim().toLowerCase()).filter(Boolean), isActive: v.isActive,
  }), { invalidate: [["products"], ["dashboard"]], success: p => `${p.name} saved`, onSuccess: () => navigate("/products") });

  const archive = useAction(() => api.deleteProduct(product!.id), {
    invalidate: [["products"]], success: "Product archived", onSuccess: () => navigate("/products"),
  });
  const purge = useAction(() => api.deleteProduct(product!.id, { permanent: true }), {
    invalidate: [["products"], ["dashboard"]], success: `${product?.name ?? "Product"} deleted`, onSuccess: () => navigate("/products"),
  });

  return (
    <>
      <Link to="/products" className={buttonClass({ variant: "ghost", size: "sm", className: "mb-2 -ml-2" })}><ArrowLeft className="size-4" /> Products</Link>
      <PageHeader title={product ? `Edit ${product.name}` : "New product"}
        actions={product && <>
          {product.isActive && <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}><Archive className="size-3.5" /> Archive</Button>}
          {canPurge && <Button variant="outline" size="sm" className="text-danger" onClick={() => setDeleteOpen(true)}><Trash2 className="size-3.5" /> Delete permanently</Button>}
        </>} />

      <form onSubmit={handleSubmit(v => save.mutate(v))} noValidate>
        <Card className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Input label="Name" error={errors.name?.message} {...register("name")} /></div>
          <Input label="Slug (web address)" error={errors.slug?.message} hint="Used in the shop link" {...register("slug")} />
          <Select label="Department" error={errors.departmentId?.message} {...register("departmentId")}>
            <option value="">Choose…</option>
            {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <Input label="Selling price (₹)" type="number" step="0.01" min={0} inputMode="decimal" error={errors.price?.message} {...register("price")} />
          <Input label="MRP (₹)" type="number" step="0.01" min={0} inputMode="decimal" error={errors.mrp?.message} {...register("mrp")} />
          <Input label="Unit" error={errors.unit?.message} hint="Shown under the name, e.g. 1 pc, 500 g" {...register("unit")} />
          <Input label="Tags" hint="Comma separated, used by search" {...register("tags")} />

          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="size-4 accent-[var(--color-brand)]" {...register("service")} />
            This is a service (printing, binding…) and never runs out
          </label>
          {!service && (
            <>
              <Input label={product ? "Stock" : "Opening stock"} type="number" min={0} disabled={!!product && !isService(product)}
                hint={product && !isService(product) ? "Change stock from Inventory so it's logged" : undefined}
                error={errors.stock?.message} {...register("stock")} />
              <Input label="Warn when stock is at or below" type="number" min={0} error={errors.lowStockAt?.message} {...register("lowStockAt")} />
            </>
          )}
          <div className="sm:col-span-2">
            <PhotoField value={watch("image")} onChange={url => setValue("image", url, { shouldDirty: true })} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="size-4 accent-[var(--color-brand)]" {...register("isActive")} />
            Visible in the shop
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Link to="/products" className={buttonClass({ variant: "outline" })}>Cancel</Link>
            <Button type="submit" loading={save.isPending}>{product ? "Save changes" : "Create product"}</Button>
          </div>
        </Card>
      </form>

      {product && (
        <ConfirmDialog open={archiveOpen} onOpenChange={setArchiveOpen} title={`Archive ${product.name}?`}
          message="It disappears from the shop. Past orders keep it, and you can make it visible again later." confirmLabel="Archive"
          loading={archive.isPending} onConfirm={() => archive.mutate(undefined)} danger />
      )}
      {product && (
        <ConfirmDialog open={deleteOpen} onOpenChange={setDeleteOpen} title={`Delete ${product.name} permanently?`}
          message="It's removed from the shop and from this list for good, along with its stock history. Past orders still show it on their bills. This can't be undone; archive it instead if you might sell it again."
          confirmLabel="Delete permanently" loading={purge.isPending} onConfirm={() => purge.mutate(undefined)} danger />
      )}
    </>
  );
}
