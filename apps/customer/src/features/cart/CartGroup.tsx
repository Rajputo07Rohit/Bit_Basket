import { Link } from "react-router-dom";
import { Camera, Clock, FileText, Trash2 } from "lucide-react";
import { DEPT_EMOJI, formatPrice, opensLabel, productEmoji, type Department, type Product } from "@bit/shared";
import { QuantityStepper, cn } from "@bit/ui";
import { useCart, type Line } from "./cartStore";

export interface LineIssue { message: string; blocking: boolean }

/** Problems with a line against live product data (stock, availability). */
export function lineIssue(line: Line, product: Product | undefined, dept: Department | undefined): LineIssue | null {
  if (dept && !dept.isOpen) return { message: `${dept.name} is closed · ${opensLabel(dept).toLowerCase()}`, blocking: true };
  if (line.print) return null;
  if (!product || !product.isActive) return { message: "No longer available", blocking: true };
  if (product.stock <= 0) return { message: "Sold out", blocking: true };
  if (product.stock < line.qty) return { message: `Only ${product.stock} left, reduce quantity`, blocking: true };
  return null;
}

export function CartGroup({ dept, lines, products }: { dept?: Department; lines: Line[]; products: Record<string, Product> }) {
  const add = useCart(s => s.add);
  const dec = useCart(s => s.dec);
  const remove = useCart(s => s.remove);
  const groupTotal = lines.reduce((t, l) => t + l.price * l.qty, 0);

  return (
    <section className="overflow-hidden rounded-card border border-line/70 bg-card shadow-card">
      <header className="flex items-center gap-3 border-b border-line/70 bg-surface/60 px-4 py-3">
        <span className="text-2xl">{dept ? DEPT_EMOJI[dept.slug] : "🛍️"}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display font-bold">{dept?.name ?? "Items"}</p>
          {dept && (dept.isOpen
            ? <p className="flex items-center gap-1 text-xs text-brand-dark"><Clock className="size-3" /> Delivery in {dept.etaMinutes} min</p>
            : <p className="text-xs font-semibold text-danger">Closed · {opensLabel(dept).toLowerCase()}</p>)}
        </div>
        <span className="font-display text-sm font-bold tabular-nums">{formatPrice(groupTotal)}</span>
      </header>

      <ul className="divide-y divide-line/70">
        {lines.map(l => {
          const p = products[l.productId];
          const issue = lineIssue(l, p, dept);
          const emoji = l.print ? null : productEmoji(l.slug ?? p?.slug ?? l.name.toLowerCase().replace(/\W+/g, "-"), dept?.slug);
          const name = l.print ? l.print.fileName : l.name;
          return (
            <li key={l.productId} className={cn("flex gap-3 px-4 py-3", issue?.blocking && "bg-danger/5")}>
              <span className={cn("grid size-14 shrink-0 place-items-center rounded-xl text-2xl", l.print ? "bg-print/10 text-print" : "bg-surface")}>
                {l.print?.passport ? <Camera className="size-6" /> : l.print ? <FileText className="size-6" /> : emoji}
              </span>
              <div className="min-w-0 flex-1">
                {l.slug ? <Link to={`/p/${l.slug}`} className="line-clamp-2 text-sm font-medium hover:underline">{name}</Link>
                  : <p className="line-clamp-2 text-sm font-medium">{name}</p>}
                <p className="text-xs text-muted">
                  {l.print ? l.name.split(" · ").slice(1).join(" · ") : `${formatPrice(l.price)}${p?.unit ? ` · ${p.unit}` : ""}`}
                </p>
                {l.print?.instructions && <p className="mt-0.5 line-clamp-2 text-xs text-ink/80 italic">“{l.print.instructions}”</p>}
                {issue && <p className="mt-1 text-xs font-semibold text-danger">{issue.message}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                <span className="font-display text-sm font-bold tabular-nums">{formatPrice(l.price * l.qty)}</span>
                {l.print
                  ? <button type="button" onClick={() => remove(l.productId)} className="flex items-center gap-1 text-xs font-semibold text-danger hover:underline"><Trash2 className="size-3.5" /> Remove</button>
                  : <QuantityStepper qty={l.qty} max={p?.stock ?? l.qty} onDec={() => dec(l.productId)}
                      onAdd={() => add({ productId: l.productId, name: l.name, price: l.price, deptId: l.deptId, slug: l.slug })} />}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
