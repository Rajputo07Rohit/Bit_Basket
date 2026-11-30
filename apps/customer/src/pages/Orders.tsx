import { useState } from "react";
import { Link } from "react-router-dom";
import { ReceiptText } from "lucide-react";
import { ACTIVE_STATUSES } from "@bit/shared";
import { EmptyState, ErrorState, SkeletonRow, buttonClass, cn } from "@bit/ui";
import { useMyOrders } from "../hooks/useOrders";
import { useDeptMap } from "../hooks/useDepartments";
import { OrderCard } from "../features/orders/OrderCard";

type Tab = "active" | "past";

export default function Orders() {
  const orders = useMyOrders();
  const depts = useDeptMap();
  const all = orders.data ?? [];
  const active = all.filter(o => ACTIVE_STATUSES.includes(o.status));
  const past = all.filter(o => !ACTIVE_STATUSES.includes(o.status));
  const [tab, setTab] = useState<Tab | null>(null);
  const current: Tab = tab ?? (active.length ? "active" : "past");
  const list = current === "active" ? active : past;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Your orders</h1>

      <div role="tablist" className="grid grid-cols-2 rounded-xl bg-line/60 p-1">
        {([["active", `Active${active.length ? ` (${active.length})` : ""}`], ["past", "Past"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={current === k} onClick={() => setTab(k)}
            className={cn("h-9 rounded-lg text-sm font-semibold transition-colors", current === k ? "bg-card text-ink shadow-card" : "text-muted")}>
            {label}
          </button>
        ))}
      </div>

      {orders.isError ? <ErrorState title="Couldn't load your orders" error={orders.error} onRetry={() => orders.refetch()} retrying={orders.isFetching} />
        : orders.isPending ? <div className="rounded-card bg-card px-4">{Array.from({ length: 4 }, (_, i) => <SkeletonRow key={i} />)}</div>
        : list.length === 0 ? (
          <EmptyState icon={ReceiptText} title={current === "active" ? "No active orders" : "No past orders yet"}
            message={current === "active" ? "Anything you order will show up here with live tracking." : "Your delivered and cancelled orders will appear here."}
            action={<Link to="/" className={buttonClass()}>Start shopping</Link>} />
        ) : (
          <div className="flex flex-col gap-3">{list.map(o => <OrderCard key={o.id} order={o} dept={depts.map[o.departmentId]} />)}</div>
        )}
    </div>
  );
}
