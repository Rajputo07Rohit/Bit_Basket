import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import { opensLabel, type Department, type Product } from "@bit/shared";
import { Price, QuantityStepper, cn } from "@bit/ui";
import { useCart, useQty } from "../cart/cartStore";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product: p, dept, className }: { product: Product; dept?: Department; className?: string }) {
  const qty = useQty(p.id);
  const add = useCart(s => s.add);
  const dec = useCart(s => s.dec);
  const out = p.stock <= 0;
  const closed = dept ? !dept.isOpen : false;
  const low = !out && p.lowStockAt > 0 && p.stock <= p.lowStockAt;
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;

  return (
    <div className={cn("group relative flex flex-col rounded-card border border-line/70 bg-card p-2 shadow-card transition-shadow hover:shadow-md", className)}>
      <div className="relative">
        <Link to={`/p/${p.slug}`} aria-label={p.name} className={cn("block", out && "opacity-50 grayscale")}>
          <ProductImage src={p.image} alt={p.name} slug={p.slug} dept={dept?.slug} />
        </Link>
        {off > 0 && (
          <span className="absolute top-1.5 left-1.5 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-sm">{off}% OFF</span>
        )}
        {out ? (
          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-ink/80 px-2 py-1 text-[10px] font-bold text-card">SOLD OUT</span>
        ) : (
          <div className="absolute right-1.5 -bottom-3">
            <QuantityStepper qty={qty} disabled={closed} max={p.stock}
              onAdd={() => add({ productId: p.id, name: p.name, price: p.price, deptId: p.departmentId, slug: p.slug })}
              onDec={() => dec(p.id)} />
          </div>
        )}
      </div>

      <Link to={`/p/${p.slug}`} className="flex flex-1 flex-col px-1 pt-4 pb-1">
        <Price price={p.price} mrp={p.mrp} />
        <h3 className="mt-1 line-clamp-2 min-h-9 font-sans text-[13px] leading-[18px] font-medium tracking-normal">{p.name}</h3>
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-[11px] text-muted">
          <span>{p.unit}</span>
          {dept && (closed
            ? <span className="font-semibold text-danger">{opensLabel(dept)}</span>
            : <span className="inline-flex items-center gap-0.5"><Clock className="size-3" />{dept.etaMinutes} min</span>)}
          {low && <span className="rounded bg-danger/10 px-1 font-semibold text-danger">Only {p.stock} left</span>}
        </div>
      </Link>
    </div>
  );
}
