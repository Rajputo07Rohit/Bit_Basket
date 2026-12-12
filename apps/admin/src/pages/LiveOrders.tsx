import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ClipboardList, Clock, RefreshCw } from "lucide-react";
import {
  ACTIVE_STATUSES, api, formatDateTime, formatPrice, formatTime, minutesSince, ORDER_STATUS, PAYMENT_LABEL, scheduleLabel, timeAgo, type Order, type OrderStatus,
} from "@bit/shared";
import { Badge, Button, Card, EmptyState, StatusBadge, cn } from "@bit/ui";
import { DeptBadge, PageHeader, QueryView, SearchBox, Segmented, SelectSm, Table, Td, Th } from "../components/common";
import { NextStatusButton } from "../components/OrderActions";
import { useDepartments, useDeptMap, useMyDeptFilter } from "../hooks";

const BOARD: OrderStatus[] = ["placed", "accepted", "preparing", "ready", "out_for_delivery"];
/** Minutes before a waiting order is flagged as late. */
const LATE_AFTER = 20;

type View = "board" | "history";

export default function LiveOrders() {
  const [view, setView] = useState<View>("board");
  const [dept, setDept] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | OrderStatus>("");
  const depts = useDeptMap();
  const allDepts = useDepartments().data ?? [];
  const mine = useMyDeptFilter();

  const query = useQuery({
    queryKey: ["orders", "list", view, dept, q, status],
    queryFn: () => api.getOrders({
      dept: dept || undefined, q: q || undefined,
      status: view === "board" ? ACTIVE_STATUSES : status ? [status] : undefined,
    }),
    refetchInterval: view === "board" ? 10_000 : false,
  });

  const byStatus = useMemo(() => {
    const m = new Map<OrderStatus, Order[]>(BOARD.map(s => [s, []]));
    // Oldest first inside a column: that's the next one to handle.
    [...(query.data ?? [])].reverse().forEach(o => m.get(o.status)?.push(o));
    return m;
  }, [query.data]);
  const awaitingPayment = (query.data ?? []).filter(o => o.status === "payment_pending").length;

  return (
    <>
      <PageHeader title="Live orders"
        description={view === "board" ? "Updates every 10 seconds. Oldest orders are at the top of each column." : "All orders, newest first."}
        actions={<>
          <Button variant="ghost" size="sm" onClick={() => query.refetch()} aria-label="Refresh"><RefreshCw className={cn("size-4", query.isFetching && "animate-spin")} /></Button>
          <Segmented value={view} onChange={setView} options={[{ value: "board", label: "Board" }, { value: "history", label: "All orders" }]} />
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search order number" />
        <SelectSm value={dept} onChange={e => setDept(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {allDepts.filter(d => mine(d.id)).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </SelectSm>
        {view === "history" && (
          <SelectSm value={status} onChange={e => setStatus(e.target.value as OrderStatus | "")} aria-label="Status">
            <option value="">Any status</option>
            {(Object.keys(ORDER_STATUS) as OrderStatus[]).map(s => <option key={s} value={s}>{ORDER_STATUS[s].label}</option>)}
          </SelectSm>
        )}
        {view === "board" && awaitingPayment > 0 && <Badge tone="muted">{awaitingPayment} waiting for online payment</Badge>}
      </div>

      <QueryView query={query} title="Couldn't load orders">
        {orders => view === "board" ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {BOARD.map(s => (
              <section key={s} className="flex min-w-0 flex-col gap-2 rounded-card bg-line/30 p-2">
                <h2 className="flex items-center justify-between px-1 pt-1 text-xs font-semibold text-muted">
                  {ORDER_STATUS[s].label}<Badge tone="muted">{byStatus.get(s)!.length}</Badge>
                </h2>
                {byStatus.get(s)!.map(o => <OrderCard key={o.id} order={o} dept={depts.get(o.departmentId)} />)}
                {!byStatus.get(s)!.length && <p className="px-1 py-4 text-center text-xs text-muted">Nothing here</p>}
              </section>
            ))}
          </div>
        ) : orders.length ? (
          <Table>
            <thead><tr><Th>Order</Th><Th>Placed</Th><Th>Department</Th><Th>Customer</Th><Th>Status</Th><Th>Payment</Th><Th className="text-right">Total</Th></tr></thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id} className="hover:bg-surface/60">
                  <Td><Link to={`/orders/${o.id}`} className="font-semibold text-brand hover:underline">{o.orderNo}</Link></Td>
                  <Td className="text-muted">{formatDateTime(o.createdAt)}</Td>
                  <Td><DeptBadge dept={depts.get(o.departmentId)} /></Td>
                  <Td>{o.customer?.name || "—"}</Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td className="text-xs text-muted">{PAYMENT_LABEL[o.paymentMode]} · {o.paymentStatus}</Td>
                  <Td className="text-right font-semibold tabular-nums">{formatPrice(o.total)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <Card><EmptyState icon={ClipboardList} title="No orders match" /></Card>}
      </QueryView>
    </>
  );
}

function OrderCard({ order: o, dept }: { order: Order; dept?: Parameters<typeof DeptBadge>[0]["dept"] }) {
  const waited = minutesSince(o.statusHistory.at(-1)?.at ?? o.createdAt);
  // A scheduled order isn't late while its slot is still more than 30 minutes away.
  const dueSoon = !o.scheduledFor || new Date(o.scheduledFor).getTime() - Date.now() < 30 * 60_000;
  const overdue = !!o.etaAt && new Date(o.etaAt).getTime() < Date.now();
  const late = (["placed", "accepted", "preparing"].includes(o.status) && waited >= LATE_AFTER && dueSoon) || overdue;
  return (
    <div className={cn("relative rounded-xl border bg-card p-3 shadow-card transition hover:border-brand/40", late ? "border-danger/50" : "border-line/70")}>
      <div className="flex items-center justify-between gap-2">
        {/* Stretched link: the whole card opens the order, the action button sits above it. */}
        <Link to={`/orders/${o.id}`} className="font-semibold after:absolute after:inset-0 after:rounded-xl">{o.orderNo}</Link>
        <span className="text-sm font-semibold tabular-nums">{formatPrice(o.total)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <DeptBadge dept={dept} />
        {o.paymentMode === "cod" && <Badge tone="warning">COD</Badge>}
        {o.scheduledFor && <Badge tone="info"><CalendarClock className="size-3" /> {scheduleLabel(o.scheduledFor)}</Badge>}
      </div>
      <p className="mt-2 line-clamp-2 text-xs text-muted">{o.items.map(i => `${i.qty}× ${i.name}`).join(", ")}</p>
      <p className="mt-1 text-xs text-muted">{o.address.hostel}, room {o.address.room}{!o.scheduledFor && o.slot && ` · slot ${o.slot}`}</p>
      {o.etaAt && <p className={cn("mt-0.5 text-xs", overdue ? "font-semibold text-danger" : "text-muted")}>Due by {formatTime(o.etaAt)}</p>}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className={cn("flex items-center gap-1 text-xs whitespace-nowrap", late ? "font-semibold text-danger" : "text-muted")}>
          <Clock className="size-3" /> {timeAgo(o.statusHistory.at(-1)?.at ?? o.createdAt)}
        </span>
        <NextStatusButton order={o} className="relative z-10 ml-auto" />
      </div>
    </div>
  );
}
