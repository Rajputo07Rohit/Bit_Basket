import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bike, HelpCircle, MapPin, Wand2, Clock, CreditCard, FileDown, CalendarClock } from "lucide-react";
import {
  CANCELLABLE, DEPT_EMOJI, ORDER_STATUS, PAYMENT_LABEL, STATUS_FLOW, USE_MOCK, formatDateTime, formatPrice, formatTime, nextStatus, scheduleLabel, type Order,
} from "@bit/shared";
import { Button, Card, ConfirmDialog, ErrorState, Skeleton, StatusBadge, buttonClass, cn } from "@bit/ui";
import { useCancelOrder, useOrder, useReorder, useUpdateStatus } from "../hooks/useOrders";
import { useDeptMap } from "../hooks/useDepartments";
import { OrderTimeline } from "../features/orders/OrderTimeline";
import { OrderFeedback } from "../features/orders/OrderFeedback";
import { PageHeader } from "../layouts/PageHeader";

/** Headline for an open order: when it should arrive. */
function useArrival(o?: Order) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!o) return { title: "", sub: "" };
  if (o.status === "delivered") return { title: "Delivered 🎉", sub: "" };
  if (o.status === "cancelled") return { title: "Order cancelled", sub: "" };
  if (o.status === "payment_pending") return { title: "Waiting for payment", sub: "" };
  if (o.etaAt) {
    const mins = Math.round((new Date(o.etaAt).getTime() - now) / 60_000);
    return {
      title: `Arriving by ${formatTime(o.etaAt)}`,
      sub: mins > 90 && o.scheduledFor ? `Scheduled · ${scheduleLabel(o.scheduledFor)}` : mins > 1 ? `In about ${mins} min` : "Any minute now",
    };
  }
  if (o.scheduledFor) return { title: `Scheduled · ${scheduleLabel(o.scheduledFor)}`, sub: "" };
  return { title: "Arriving soon", sub: "" };
}

export default function OrderTracking() {
  const { id = "" } = useParams();
  const order = useOrder(id);
  const depts = useDeptMap();
  const cancel = useCancelOrder();
  const advance = useUpdateStatus();
  const reorder = useReorder();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const o = order.data;
  const arrival = useArrival(o);

  if (order.isError) return <><PageHeader title="Order" fallback="/orders" /><ErrorState title="Couldn't load this order" error={order.error} onRetry={() => order.refetch()} /></>;
  if (!o) return <div className="mx-auto max-w-3xl space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-40 w-full rounded-card" /><Skeleton className="h-64 w-full rounded-card" /></div>;

  const dept = depts.map[o.departmentId];
  const step = STATUS_FLOW.indexOf(o.status);
  const next = nextStatus(o.status);
  const finished = o.status === "delivered" || o.status === "cancelled";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader title={`Order #${o.orderNo}`} sub={formatDateTime(o.createdAt)} fallback="/orders" right={<StatusBadge status={o.status} />} />

      {/* Hero status card */}
      <Card className={cn("overflow-hidden p-0", !finished && "border-brand/30")}>
        <div className={cn("flex items-center gap-4 p-4 md:p-5", o.status === "cancelled" ? "bg-danger/8" : "bg-brand-soft/60")}>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-card text-3xl shadow-card">{dept ? DEPT_EMOJI[dept.slug] : "📦"}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-muted uppercase">{dept?.name}</p>
            <p className="font-display text-xl font-extrabold">{arrival.title}</p>
            {arrival.sub && <p className="text-sm font-semibold text-brand-dark">{arrival.sub}</p>}
            {!finished && o.status !== "payment_pending" && <p className="text-xs text-muted">{ORDER_STATUS[o.status].label} · updates automatically</p>}
          </div>
        </div>
        {!finished && step >= 0 && (
          <div className="flex gap-1 px-4 pb-4 pt-3 md:px-5" aria-label={`Step ${step + 1} of ${STATUS_FLOW.length}`}>
            {STATUS_FLOW.map((s, i) => <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-line")} />)}
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-base font-bold">Order status</h2>
          <OrderTimeline order={o} />
          {o.status === "out_for_delivery" && (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-dark"><Bike className="size-4" /> Your rider is on the way to {o.address.hostel}</p>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-3 text-base font-bold">Items</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {o.items.map(i => (
                <li key={i.productId} className="flex justify-between gap-3">
                  <span className="min-w-0"><span className="font-semibold text-brand-dark">{i.qty}×</span> {i.name}</span>
                  <span className="shrink-0 tabular-nums">{formatPrice(i.price * i.qty)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-1.5 border-t border-dashed border-line pt-3 text-sm">
              <div className="flex justify-between"><span className="text-muted">Item total</span><span className="tabular-nums">{formatPrice(o.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Delivery fee</span><span className="tabular-nums">{formatPrice(o.deliveryFee)}</span></div>
              <div className="flex justify-between font-display text-base font-extrabold"><span>Total</span><span className="tabular-nums">{formatPrice(o.total)}</span></div>
            </div>
          </Card>
          <Card className="flex flex-col gap-2.5 text-sm">
            <p className="flex items-center gap-2"><MapPin className="size-4 text-brand" /> {o.address.hostel}, Room {o.address.room}</p>
            {o.scheduledFor ? <p className="flex items-center gap-2"><CalendarClock className="size-4 text-brand" /> Scheduled for {scheduleLabel(o.scheduledFor)}</p>
              : o.slot && <p className="flex items-center gap-2"><Clock className="size-4 text-brand" /> Slot {o.slot}</p>}
            <p className="flex items-center gap-2"><CreditCard className="size-4 text-brand" /> {PAYMENT_LABEL[o.paymentMode]} · <span className="capitalize">{o.paymentStatus}</span></p>
          </Card>
        </div>
      </div>

      {o.status === "delivered" && <OrderFeedback order={o} />}

      <div className="flex flex-wrap gap-2">
        {o.status === "delivered" && <Link to={`/orders/${o.id}/invoice`} className={buttonClass()}><FileDown className="size-4" /> Download invoice</Link>}
        {o.status === "payment_pending" && <Link to={`/payment/${o.groupId}`} className={buttonClass()}>Complete payment</Link>}
        {CANCELLABLE.includes(o.status) && <Button variant="outline" className="text-danger" onClick={() => setConfirmCancel(true)}>Cancel order</Button>}
        {finished && <Button variant="outline" loading={reorder.isPending} onClick={() => reorder.mutate(o)}>Reorder</Button>}
        <Link to="/help" className={buttonClass({ variant: "ghost" })}><HelpCircle className="size-4" /> Need help?</Link>
        {USE_MOCK && next && o.status !== "payment_pending" && (
          <Button variant="ghost" size="sm" className="ml-auto text-warning" loading={advance.isPending}
            onClick={() => advance.mutate({ id: o.id, status: next })} title="Dev only: simulates the shop updating the order">
            <Wand2 className="size-3.5" /> Advance status
          </Button>
        )}
      </div>

      <ConfirmDialog open={confirmCancel} onOpenChange={setConfirmCancel} danger title="Cancel this order?"
        message={o.paymentStatus === "paid" ? `You'll get ${formatPrice(o.total)} back to your original payment method.` : "The shop will stop preparing it."}
        confirmLabel="Yes, cancel" loading={cancel.isPending}
        onConfirm={() => cancel.mutate(o.id, { onSuccess: () => setConfirmCancel(false) })} />
    </div>
  );
}
