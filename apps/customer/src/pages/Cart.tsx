import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Info, ShoppingCart, Trash2 } from "lucide-react";
import { formatPrice } from "@bit/shared";
import { Button, Card, ConfirmDialog, EmptyState, SkeletonRow, buttonClass } from "@bit/ui";
import { useCart } from "../features/cart/cartStore";
import { CartGroup } from "../features/cart/CartGroup";
import { BillDetails } from "../features/cart/BillDetails";
import { useCartSummary } from "../features/cart/useCartSummary";
import { PageHeader } from "../layouts/PageHeader";

export default function Cart() {
  const navigate = useNavigate();
  const clear = useCart(s => s.clear);
  const [confirmClear, setConfirmClear] = useState(false);
  const s = useCartSummary();

  if (!s.lines.length) {
    return (
      <>
        <PageHeader title="Your cart" />
        <EmptyState icon={ShoppingCart} title="Your cart is empty" message="Add notebooks, snacks or upload something to print."
          action={<div className="flex flex-wrap justify-center gap-2"><Link to="/" className={buttonClass()}>Start shopping</Link><Link to="/print" className={buttonClass({ variant: "outline" })}>Print a PDF</Link></div>} />
      </>
    );
  }

  const deliveries = s.deptIds.length;
  const checkout = (
    <Button className="w-full" disabled={s.blocked || s.loading} onClick={() => navigate("/checkout")}>
      {s.blocked ? "Fix items to continue" : <>Proceed to checkout <ArrowRight className="size-4" /></>}
    </Button>
  );

  return (
    <div className="pb-24 md:pb-0">
      <PageHeader title="Your cart" sub={`${s.count} item${s.count > 1 ? "s" : ""}${deliveries > 1 ? ` · ${deliveries} deliveries` : ""}`}
        right={<Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirmClear(true)}><Trash2 className="size-4" /><span className="max-sm:sr-only">Clear</span></Button>} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {deliveries > 1 && (
            <p className="flex items-start gap-2 rounded-card bg-info/10 px-3 py-2.5 text-xs text-info">
              <Info className="mt-0.5 size-4 shrink-0" /> Your items come from {deliveries} departments, so they'll arrive in {deliveries} separate deliveries.
            </p>
          )}
          {s.loading
            ? <Card>{Array.from({ length: 3 }, (_, i) => <SkeletonRow key={i} />)}</Card>
            : s.deptIds.map(id => <CartGroup key={id} dept={s.depts.map[id]} lines={s.byDept[id]!} products={s.productMap} />)}
          <Link to="/" className="self-start text-sm font-semibold text-brand hover:underline">+ Add more items</Link>
        </div>

        <Card className="lg:sticky lg:top-24">
          <BillDetails subtotal={s.subtotal} savings={s.savings} deliveryFee={s.deliveryFee} deliveries={deliveries} total={s.total} />
          <div className="mt-4 hidden md:block">{checkout}</div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-[4.5rem] z-20 border-t border-line/70 bg-card/95 px-4 py-3 backdrop-blur-lg md:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="shrink-0"><p className="text-[11px] text-muted">To pay</p><p className="font-display text-lg font-extrabold tabular-nums">{formatPrice(s.total)}</p></div>
          <div className="flex-1">{checkout}</div>
        </div>
      </div>

      <ConfirmDialog open={confirmClear} onOpenChange={setConfirmClear} danger title="Clear your cart?"
        message="All items, including print jobs, will be removed." confirmLabel="Clear cart"
        onConfirm={() => { clear(); setConfirmClear(false); }} />
    </div>
  );
}
