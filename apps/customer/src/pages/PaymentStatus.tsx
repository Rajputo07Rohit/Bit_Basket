import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Check, Clock, Loader2, ShieldCheck, X } from "lucide-react";
import { DEPT_EMOJI, formatPrice } from "@bit/shared";
import { Button, Card, ErrorState, buttonClass } from "@bit/ui";
import { useConfirmPayment, useOrderGroup, useStartPayment } from "../hooks/useOrders";
import { useDeptMap } from "../hooks/useDepartments";

/** After coming back from the payment page, keep asking this long before saying it didn't go through. */
const CONFIRM_FOR_MS = 45_000;
const CONFIRM_EVERY_MS = 3_000;

export default function PaymentStatus() {
  const { groupId = "" } = useParams();
  // `pay`: the order was just placed, so go and pay. `?from=cashfree`: just back from the payment page.
  const { pay: payNow = false, fail = false } = (useLocation().state as { pay?: boolean; fail?: boolean } | null) ?? {};
  const [params] = useSearchParams();
  const group = useOrderGroup(groupId);
  const pay = useStartPayment();
  const check = useConfirmPayment();
  const depts = useDeptMap();
  const started = useRef(false);
  // UPI apps often confirm a few seconds after Cashfree sends the student back.
  const [confirming, setConfirming] = useState(params.get("from") === "cashfree");

  const orders = group.data ?? [];
  const unpaid = orders.filter(o => o.status === "payment_pending");
  const failed = unpaid.some(o => o.paymentStatus === "failed");
  const placed = orders.filter(o => o.status !== "payment_pending" && o.status !== "cancelled");
  const needsPayment = unpaid.length > 0;
  const paidOnline = placed.length > 0 && placed.every(o => o.paymentMode !== "cod" && o.paymentStatus === "paid");

  // Once, on landing: go pay, or ask whether it went through.
  useEffect(() => {
    if (!needsPayment || started.current) return;
    started.current = true;
    if (!payNow) { check.mutate(groupId); return; }
    // So that Back from Cashfree doesn't bounce straight to Cashfree again.
    window.history.replaceState({ ...window.history.state, usr: null }, "");
    pay.mutate({ groupId, fail });
  }, [needsPayment, pay, check, groupId, payNow, fail]);

  // While confirming: ask Cashfree every few seconds; stop when paid, failed, or after a while.
  const checking = useRef(false);
  checking.current = check.isPending;
  useEffect(() => {
    if (!confirming || !needsPayment || failed) return;
    const tick = setInterval(() => { if (!checking.current) check.mutate(groupId); }, CONFIRM_EVERY_MS);
    const stop = setTimeout(() => setConfirming(false), CONFIRM_FOR_MS);
    return () => { clearInterval(tick); clearTimeout(stop); };
  }, [confirming, needsPayment, failed, check, groupId]);

  // Back from Cashfree can revive this page frozen mid-spinner.
  useEffect(() => {
    const revived = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload(); };
    window.addEventListener("pageshow", revived);
    return () => window.removeEventListener("pageshow", revived);
  }, []);

  if (group.isError) return <ErrorState title="Couldn't find this order" error={group.error} onRetry={() => group.refetch()} />;

  const total = (needsPayment ? unpaid : placed).reduce((t, o) => t + o.total, 0);
  const opening = pay.isPending || (payNow && pay.isIdle && needsPayment);
  const processing = group.isPending || opening || (needsPayment && !failed && (confirming || (check.isPending && !check.data)));
  const error = pay.error ?? check.error;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center pt-6 text-center md:pt-12">
      {processing ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-brand-soft"><Loader2 className="size-12 animate-spin text-brand" /></span>
          <h1 className="mt-6 text-2xl font-extrabold">{opening ? "Opening secure payment…" : "Confirming your payment…"}</h1>
          <p className="mt-1 text-sm text-muted">
            {opening ? "You'll pay on Cashfree's secure page." : "This can take a few seconds after you approve it in your UPI app. Please don't close this page."}
          </p>
        </>
      ) : needsPayment ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-danger/10">
            {failed ? <X className="size-12 text-danger" strokeWidth={3} /> : <Clock className="size-12 text-danger" strokeWidth={2.5} />}
          </span>
          <h1 className="mt-6 text-2xl font-extrabold">{failed ? "Payment failed" : "Payment not received yet"}</h1>
          <p className="mt-1 text-sm text-muted">
            {error ? error.message
              : failed ? "The payment didn't go through and no money was taken. Your order is saved for 30 minutes, so you can try again."
              : "If money has left your account, don't pay again: it will show up here within a few minutes. Otherwise, your order is saved for 30 minutes."}
          </p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Button onClick={() => pay.mutate({ groupId })}>{failed ? "Try again" : "Pay"} · {formatPrice(total)}</Button>
            <Button variant="outline" onClick={() => { pay.reset(); setConfirming(true); check.mutate(groupId); }}>I've paid, check again</Button>
            <Link to="/orders" className={buttonClass({ variant: "ghost" })}>View my orders</Link>
          </div>
        </>
      ) : !placed.length ? (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-danger/10"><X className="size-12 text-danger" strokeWidth={3} /></span>
          <h1 className="mt-6 text-2xl font-extrabold">Order cancelled</h1>
          <p className="mt-1 text-sm text-muted">If you paid for it, the money goes back to the same UPI or card in 3–5 days.</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Link to="/" className={buttonClass()}>Back to the shop</Link>
            <Link to="/orders" className={buttonClass({ variant: "outline" })}>View my orders</Link>
          </div>
        </>
      ) : (
        <>
          <span className="grid size-24 place-items-center rounded-full bg-brand text-white shadow-float animate-[pulse-ring_1.6s_ease-out_2]"><Check className="size-12" strokeWidth={3} /></span>
          <h1 className="mt-6 text-2xl font-extrabold">{paidOnline ? "Payment successful! 🎉" : "Order placed! 🎉"}</h1>
          {paidOnline ? (
            <>
              <p className="mt-2 text-3xl font-extrabold text-brand tabular-nums">{formatPrice(total)} paid</p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark">
                <ShieldCheck className="size-3.5" /> Payment confirmed · your order is placed
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted">Keep {formatPrice(total)} ready in cash.</p>
          )}
          <p className="mt-3 text-sm text-muted">We'll bring it to {placed[0].address.hostel}, Room {placed[0].address.room}.</p>
          <Card className="mt-6 w-full p-0 text-left">
            <ul className="divide-y divide-line/70">
              {placed.map(o => {
                const d = depts.map[o.departmentId];
                return (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex items-center gap-3 p-3 hover:bg-surface">
                      <span className="text-2xl">{d ? DEPT_EMOJI[d.slug] : "📦"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">{d?.name} · #{o.orderNo}</span>
                        <span className="block text-xs text-muted">{o.items.length} item{o.items.length > 1 ? "s" : ""} · {formatPrice(o.total)}{o.paymentStatus === "paid" ? " · Paid" : ""}</span>
                      </span>
                      <span className="text-sm font-semibold text-brand">Track</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
          <div className="mt-6 flex w-full flex-col gap-2">
            <Link to={placed.length === 1 ? `/orders/${placed[0].id}` : "/orders"} className={buttonClass()}>Track order</Link>
            <Link to="/" className={buttonClass({ variant: "ghost" })}>Continue shopping</Link>
          </div>
        </>
      )}
    </div>
  );
}
