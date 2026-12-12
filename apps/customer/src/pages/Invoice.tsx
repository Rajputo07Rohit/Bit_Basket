import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileDown } from "lucide-react";
import { PAYMENT_LABEL, formatDateTime, formatPrice } from "@bit/shared";
import { Button, ErrorState, LogoMark, Skeleton, buttonClass } from "@bit/ui";
import { BUSINESS, showPhone } from "../contact";
import { useAuth } from "../features/auth/authStore";
import { useDeptMap } from "../hooks/useDepartments";
import { useOrder } from "../hooks/useOrders";

/**
 * Printable invoice for a delivered order. "Download PDF" opens the browser's print dialog,
 * where "Save as PDF" gives the file (works the same on phones and laptops).
 */
export default function Invoice() {
  const { id = "" } = useParams();
  const order = useOrder(id);
  const user = useAuth(s => s.user)!;
  const depts = useDeptMap();
  const o = order.data;

  // The file name the browser suggests when saving as PDF.
  useEffect(() => {
    if (!o) return;
    const before = document.title;
    document.title = `BitBasket-invoice-${o.orderNo}`;
    return () => { document.title = before; };
  }, [o]);

  if (order.isError) return <div className="p-4"><ErrorState title="Couldn't load this invoice" error={order.error} onRetry={() => order.refetch()} /></div>;
  if (!o) return <div className="mx-auto max-w-2xl space-y-3 p-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-96 w-full" /></div>;

  const delivered = o.statusHistory.findLast(h => h.status === "delivered")?.at;
  const toolbar = (
    <div className="mx-auto mb-4 flex max-w-2xl items-center justify-between gap-2 print:hidden">
      <Link to={`/orders/${o.id}`} className={buttonClass({ variant: "ghost", size: "sm" })}><ArrowLeft className="size-4" /> Back to order</Link>
      {o.status === "delivered" && <Button onClick={() => window.print()}><FileDown className="size-4" /> Download PDF</Button>}
    </div>
  );

  if (o.status !== "delivered") {
    return (
      <div className="min-h-dvh bg-surface p-4">
        {toolbar}
        <p className="mx-auto max-w-2xl rounded-card bg-card p-6 text-center text-sm text-muted">The invoice is ready once your order is delivered.</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-surface p-4 print:bg-white print:p-0">
      {toolbar}
      <article className="mx-auto max-w-2xl rounded-card bg-white p-6 text-[13px] text-neutral-900 shadow-card print:max-w-none print:rounded-none print:p-0 print:shadow-none md:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
          <div className="flex items-center gap-3">
            <LogoMark className="size-11" />
            <div>
              <p className="text-lg font-extrabold"><span className="text-[#16a34a]">Bit</span>Basket</p>
              <p className="text-xs text-neutral-500">{BUSINESS.address}</p>
              <p className="text-xs text-neutral-500">{showPhone(BUSINESS.phone)} · {BUSINESS.email}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-extrabold tracking-wide">INVOICE</p>
            <p className="text-xs text-neutral-500">No. INV-{o.orderNo}</p>
          </div>
        </header>

        <section className="grid gap-4 border-b border-neutral-200 py-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold text-neutral-500 uppercase">Billed to</p>
            <p className="font-semibold">{user.name}</p>
            <p>+91 {user.phone}</p>
            <p>{o.address.hostel}, Room {o.address.room}</p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 sm:justify-self-end">
            <dt className="text-neutral-500">Order</dt><dd className="font-semibold">#{o.orderNo}</dd>
            <dt className="text-neutral-500">Ordered</dt><dd>{formatDateTime(o.createdAt)}</dd>
            {delivered && <><dt className="text-neutral-500">Delivered</dt><dd>{formatDateTime(delivered)}</dd></>}
            <dt className="text-neutral-500">From</dt><dd>{depts.map[o.departmentId]?.name ?? "BitBasket"}</dd>
          </dl>
        </section>

        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-300 text-left text-[11px] text-neutral-500 uppercase">
              <th className="py-2 pr-2 font-semibold">Item</th>
              <th className="py-2 px-2 text-right font-semibold">Qty</th>
              <th className="py-2 px-2 text-right font-semibold">Rate</th>
              <th className="py-2 pl-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map(i => (
              <tr key={i.productId + i.name} className="border-b border-neutral-100 align-top">
                <td className="py-2 pr-2">{i.name}</td>
                <td className="py-2 px-2 text-right tabular-nums">{i.qty}</td>
                <td className="py-2 px-2 text-right tabular-nums">{formatPrice(i.price)}</td>
                <td className="py-2 pl-2 text-right tabular-nums">{formatPrice(i.price * i.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 ml-auto grid max-w-64 grid-cols-2 gap-y-1">
          <dt className="text-neutral-500">Item total</dt><dd className="text-right tabular-nums">{formatPrice(o.subtotal)}</dd>
          <dt className="text-neutral-500">Delivery fee</dt><dd className="text-right tabular-nums">{formatPrice(o.deliveryFee)}</dd>
          <dt className="border-t border-neutral-300 pt-1.5 text-base font-extrabold">Total</dt>
          <dd className="border-t border-neutral-300 pt-1.5 text-right text-base font-extrabold tabular-nums">{formatPrice(o.total)}</dd>
        </dl>

        <p className="mt-4 text-xs">
          Paid by <b>{PAYMENT_LABEL[o.paymentMode]}</b> · <span className="capitalize">{o.paymentStatus}</span>
        </p>

        <footer className="mt-8 border-t border-neutral-200 pt-3 text-center text-[11px] text-neutral-500">
          Thank you for ordering with BitBasket · {BUSINESS.site} · This is a computer-generated invoice and needs no signature.
        </footer>
      </article>
    </div>
  );
}
