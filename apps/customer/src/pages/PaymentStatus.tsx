import { useEffect, useRef } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import { DEPT_EMOJI, formatPrice } from "@bit/shared";
import { Button, Card, ErrorState, buttonClass } from "@bit/ui";
import { useConfirmPayment, useOrderGroup } from "../hooks/useOrders";
import { useDeptMap } from "../hooks/useDepartments";

export default function PaymentStatus() {
  const { groupId = "" } = useParams();
  const fail = (useLocation().state as { fail?: boolean } | null)?.fail ?? false;
  const group = useOrderGroup(groupId);
  const confirm = useConfirmPayment();
  const depts = useDeptMap();
  const started = useRef(false);

  const orders = confirm.data ?? group.data ?? [];
  const needsPayment = orders.length > 0 && orders.some(o => o.paymentMode !== "cod" && o.paymentStatus === "pending");
  const failed = orders.some(o => o.paymentStatus === "failed");
  const done = orders.length > 0 && !needsPayment && !failed;

  // Start the (mock) gateway once when we land here with an unpaid order.
  useEffect(() => {
    if (needsPayment && !started.current) { started.current = true; confirm.mutate({ groupId, fail }); }
  }, [needsPayment, confirm, groupId, fail]);

  if (group.isError) return <ErrorState title="Couldn't find this order" error={group.error} onRetry={() => group.refetch()} />;

  const total = orders.reduce((t, o) => t + o.total, 0);
  // The gateway call itself failed (network, gateway down): show a retry instead of spinning forever.
  const gatewayError = confirm.isError && !confirm.isPending;
  const processing = group.isPending || confirm.isPending || (needsPayment && !failed && !gatewayError);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center pt-6 text-center md:pt-12">
      {processing ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-brand-soft"><Loader2 className="size-12 animate-spin text-brand" /></span>
          <h1 className="mt-6 text-2xl font-extrabold">Confirming payment…</h1>
          <p className="mt-1 text-sm text-muted">Approve the request in your UPI app. Please don't close this page.</p>
        </>
      ) : gatewayError && !failed ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-danger/10"><X className="size-12 text-danger" strokeWidth={3} /></span>
          <h1 className="mt-6 text-2xl font-extrabold">Couldn't reach the payment service</h1>
          <p className="mt-1 text-sm text-muted">{confirm.error.message} No money was taken; your order is saved for 30 minutes.</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Button onClick={() => confirm.mutate({ groupId })} loading={confirm.isPending}>Try again · {formatPrice(total)}</Button>
            <Link to="/orders" className={buttonClass({ variant: "outline" })}>View my orders</Link>
          </div>
        </>
      ) : failed ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-danger/10"><X className="size-12 text-danger" strokeWidth={3} /></span>
          <h1 className="mt-6 text-2xl font-extrabold">Payment failed</h1>
          <p className="mt-1 text-sm text-muted">No money was taken. Your order is saved for 30 minutes, so you can try again.</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Button onClick={() => confirm.mutate({ groupId })} loading={confirm.isPending}>Retry payment · {formatPrice(total)}</Button>
            <Link to="/orders" className={buttonClass({ variant: "outline" })}>View my orders</Link>
          </div>
        </>
      ) : done ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-brand text-white shadow-float animate-[pulse-ring_1.6s_ease-out_2]"><Check className="size-12" strokeWidth={3} /></span>
          <h1 className="mt-6 text-2xl font-extrabold">Order placed! 🎉</h1>
          <p className="mt-1 text-sm text-muted">{orders[0].paymentMode === "cod" ? `Keep ${formatPrice(total)} ready in cash.` : `Paid ${formatPrice(total)}.`} We'll bring it to {orders[0].address.hostel}, Room {orders[0].address.room}.</p>
          <Card className="mt-6 w-full p-0 text-left">
            <ul className="divide-y divide-line/70">
              {orders.map(o => {
                const d = depts.map[o.departmentId];
                return (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex items-center gap-3 p-3 hover:bg-surface">
                      <span className="text-2xl">{d ? DEPT_EMOJI[d.slug] : "📦"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">{d?.name} · #{o.orderNo}</span>
                        <span className="block text-xs text-muted">{o.items.length} item{o.items.length > 1 ? "s" : ""}{o.slot && ` · arriving ${o.slot}`}</span>
                      </span>
                      <span className="text-sm font-semibold text-brand">Track</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Link to={orders.length === 1 ? `/orders/${orders[0].id}` : "/orders"} className={buttonClass()}>Track order</Link>
            <Link to="/" className={buttonClass({ variant: "ghost" })}>Continue shopping</Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
