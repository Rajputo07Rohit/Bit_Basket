import { Link } from "react-router-dom";
import { ChevronRight, RotateCcw } from "lucide-react";
import { DEPT_EMOJI, formatDateTime, formatPrice, type Department, type Order } from "@bit/shared";
import { Button, StatusBadge } from "@bit/ui";
import { useReorder } from "../../hooks/useOrders";

export function OrderCard({ order: o, dept }: { order: Order; dept?: Department }) {
  const reorder = useReorder();
  const canReorder = o.status === "delivered" || o.status === "cancelled";
  const summary = o.items.map(i => `${i.name.split(" (")[0]}${i.qty > 1 ? ` ×${i.qty}` : ""}`).join(", ");

  return (
    <div className="rounded-card border border-line/70 bg-card shadow-card transition-shadow hover:shadow-md">
      <Link to={`/orders/${o.id}`} className="flex gap-3 p-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface text-2xl">{dept ? DEPT_EMOJI[dept.slug] : "📦"}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-display font-bold">{dept?.name ?? "Order"} <span className="font-sans text-xs font-medium text-muted">#{o.orderNo}</span></p>
            <StatusBadge status={o.status} />
          </div>
          <p className="mt-0.5 line-clamp-1 text-sm text-muted">{summary}</p>
          <p className="mt-1 text-xs text-muted">{formatDateTime(o.createdAt)} · <span className="font-semibold text-ink">{formatPrice(o.total)}</span></p>
        </div>
        <ChevronRight className="mt-3 size-5 shrink-0 text-muted" />
      </Link>
      {canReorder && !o.items.every(i => i.productId.startsWith("print")) && (
        <div className="flex justify-end border-t border-line/70 px-4 py-2">
          <Button variant="ghost" size="sm" className="text-brand" loading={reorder.isPending} onClick={() => reorder.mutate(o)}>
            <RotateCcw className="size-3.5" /> Reorder
          </Button>
        </div>
      )}
    </div>
  );
}
