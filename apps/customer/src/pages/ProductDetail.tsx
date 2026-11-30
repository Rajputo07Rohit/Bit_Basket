import { Link, useParams } from "react-router-dom";
import { Clock, PackageX, ShieldCheck, ShoppingBag, Truck, RotateCcw } from "lucide-react";
import { DEPT_EMOJI, formatPrice } from "@bit/shared";
import { Badge, Button, EmptyState, ErrorState, Price, QuantityStepper, Skeleton, SkeletonCard, buttonClass, cn } from "@bit/ui";
import { useProduct, useProducts } from "../hooks/useProducts";
import { useDeptMap } from "../hooks/useDepartments";
import { cartTotals, useCart, useQty } from "../features/cart/cartStore";
import { ProductImage } from "../features/catalog/ProductImage";
import { ProductCard } from "../features/catalog/ProductCard";
import { ClosedBanner } from "../features/catalog/ClosedBanner";
import { PageHeader } from "../layouts/PageHeader";

export default function ProductDetail() {
  const { slug = "" } = useParams();
  const product = useProduct(slug);
  const depts = useDeptMap();
  const p = product.data;
  const dept = p ? depts.map[p.departmentId] : undefined;
  const similar = useProducts(p?.departmentId);
  const qty = useQty(p?.id ?? "");
  const add = useCart(s => s.add);
  const dec = useCart(s => s.dec);
  const cartCount = cartTotals(useCart(s => s.lines)).count;

  if (product.isError) {
    const notFound = product.error.message.includes("not found");
    return (
      <>
        <PageHeader title="Product" />
        {notFound
          ? <EmptyState icon={PackageX} title="Product not found" message="It may have been removed." action={<Link to="/" className={buttonClass()}>Back to home</Link>} />
          : <ErrorState title="Couldn't load this product" error={product.error} onRetry={() => product.refetch()} retrying={product.isFetching} />}
      </>
    );
  }

  if (!p) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="aspect-square w-full rounded-card" />
        <div className="space-y-3"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-32" /></div>
      </div>
    );
  }

  const out = p.stock <= 0;
  const closed = dept ? !dept.isOpen : false;
  const low = !out && p.lowStockAt > 0 && p.stock <= p.lowStockAt;
  const others = (similar.data ?? []).filter(x => x.id !== p.id && x.stock > 0).slice(0, 10);
  const addLine = () => add({ productId: p.id, name: p.name, price: p.price, deptId: p.departmentId, slug: p.slug });

  const stepper = out
    ? <Button disabled className="w-full md:w-48">Out of stock</Button>
    : qty > 0
      ? <QuantityStepper size="md" qty={qty} max={p.stock} disabled={closed} onAdd={addLine} onDec={() => dec(p.id)} className="w-full md:w-40" />
      : <Button onClick={addLine} disabled={closed} className="w-full md:w-48">{closed ? `Opens at ${dept?.opensAt}` : "Add to cart"}</Button>;

  return (
    <div className="flex flex-col gap-8 pb-16 md:pb-0">
      <div>
        <PageHeader title={dept ? <Link to={`/c/${dept.slug}`} className="text-base font-semibold text-brand hover:underline">{DEPT_EMOJI[dept.slug]} {dept.name}</Link> : ""} fallback="/" />
        <div className="grid gap-6 md:grid-cols-2 md:gap-10">
          <div className={cn("relative rounded-card border border-line/70 bg-card p-4 shadow-card md:p-8", out && "grayscale")}>
            <ProductImage src={p.image} alt={p.name} slug={p.slug} dept={dept?.slug} size="lg" className="mx-auto max-w-sm" />
            {p.mrp > p.price && <Badge tone="solid" className="absolute top-4 left-4">{Math.round((1 - p.price / p.mrp) * 100)}% OFF</Badge>}
          </div>

          <div className="flex flex-col gap-4">
            <div>
              <h1 className="text-2xl leading-tight font-extrabold md:text-3xl">{p.name}</h1>
              <p className="mt-1 text-sm text-muted">{p.unit}</p>
            </div>
            <div>
              <Price price={p.price} mrp={p.mrp} size="lg" />
              <p className="text-xs text-muted">Inclusive of all taxes</p>
            </div>
            {out ? <Badge tone="danger" className="self-start">Out of stock</Badge>
              : low ? <Badge tone="danger" className="self-start">Hurry, only {p.stock} left</Badge>
              : <Badge tone="brand" className="self-start">In stock</Badge>}
            {closed && dept && <ClosedBanner dept={dept} />}

            <div className="hidden md:block">{stepper}</div>

            <ul className="mt-2 grid gap-2 rounded-card border border-line/70 bg-card p-4 text-sm shadow-card">
              <li className="flex items-center gap-3"><Truck className="size-4 shrink-0 text-brand" /><span>Delivered to your room{dept && <> in about <b>{dept.etaMinutes} min</b></>}</span></li>
              <li className="flex items-center gap-3"><Clock className="size-4 text-brand" /> {dept ? `${dept.name} open ${dept.opensAt}–${dept.closesAt}` : "—"}</li>
              <li className="flex items-center gap-3"><RotateCcw className="size-4 text-brand" /> Cancel free before it's prepared</li>
              <li className="flex items-center gap-3"><ShieldCheck className="size-4 text-brand" /> Pay by UPI, card or cash</li>
            </ul>
            {p.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {p.tags.map(t => <Link key={t} to={`/search?q=${encodeURIComponent(t)}`} className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:border-brand/40 hover:text-ink">#{t}</Link>)}
              </div>
            )}
          </div>
        </div>
      </div>

      {(similar.isPending || others.length > 0) && (
        <section>
          <h2 className="mb-3 text-lg font-bold">You might also need</h2>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0">
            {similar.isPending
              ? Array.from({ length: 4 }, (_, i) => <div key={i} className="w-[9.5rem] shrink-0 sm:w-44"><SkeletonCard /></div>)
              : others.map(x => <ProductCard key={x.id} product={x} dept={dept} className="w-[9.5rem] shrink-0 snap-start sm:w-44" />)}
          </div>
        </section>
      )}

      {/* Sticky add bar on phones, above the bottom nav */}
      <div className="fixed inset-x-0 bottom-[4.5rem] z-20 border-t border-line/70 bg-card/95 px-4 py-3 backdrop-blur-lg md:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="shrink-0"><p className="font-display text-lg font-extrabold">{formatPrice(p.price)}</p><p className="text-[11px] text-muted">{p.unit}</p></div>
          <div className="flex-1">{stepper}</div>
          {cartCount > 0 && (
            <Link to="/cart" aria-label={`View cart, ${cartCount} items`} className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-brand/40 bg-brand-soft text-brand-dark">
              <ShoppingBag className="size-5" />
              <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{cartCount}</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
