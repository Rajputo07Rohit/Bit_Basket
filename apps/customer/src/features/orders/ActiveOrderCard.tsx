import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { ACTIVE_STATUSES, DEPT_EMOJI, ORDER_STATUS, STATUS_FLOW, formatTime, scheduleLabel, type Department, type Order } from "@bit/shared";
import { cn } from "@bit/ui";

/** Live order summary on Home — one tap to tracking. */
export function ActiveOrderCard({ orders, deptMap }: { orders: Order[]; deptMap: Record<string, Department> }) {
  const active = orders.filter(o => ACTIVE_STATUSES.includes(o.status) && o.status !== "payment_pending");
  if (!active.length) return null;
  const o = active[0];
  const dept = deptMap[o.departmentId];
  const step = STATUS_FLOW.indexOf(o.status);

  return (
    <Link to={`/orders/${o.id}`}
      className="flex items-center gap-3 rounded-card border border-brand/25 bg-brand-soft/60 p-3 transition-colors hover:border-brand/50 md:p-4">
      <span className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-card text-2xl shadow-card">
        {dept ? DEPT_EMOJI[dept.slug] : "📦"}
        <span className="absolute -top-1 -right-1 size-3 rounded-full bg-brand animate-pulse-ring" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-brand-dark">{ORDER_STATUS[o.status].label}
          {o.etaAt ? ` · arriving by ${formatTime(o.etaAt)}` : o.scheduledFor ? ` · ${scheduleLabel(o.scheduledFor)}` : o.slot && ` · arriving ${o.slot}`}</p>
        <p className="truncate font-display font-bold">{o.items.map(i => i.name).join(", ")}</p>
        <div className="mt-2 flex gap-1" aria-label={`Step ${step + 1} of ${STATUS_FLOW.length}`}>
          {STATUS_FLOW.map((s, i) => <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-brand/15")} />)}
        </div>
        {active.length > 1 && <p className="mt-1.5 text-[11px] text-muted">+{active.length - 1} more active order{active.length > 2 ? "s" : ""}</p>}
      </div>
      <ChevronRight className="size-5 shrink-0 text-brand" />
    </Link>
  );
}
