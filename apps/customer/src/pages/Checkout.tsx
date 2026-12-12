import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Lock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { COD_LIMIT, DEFAULT_ETA_MINUTES, MIN_ORDER, USE_MOCK, formatPrice, scheduleLabel, type PaymentMode } from "@bit/shared";
import { Button, Card, Skeleton } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";
import { useCart } from "../features/cart/cartStore";
import { useCartSummary } from "../features/cart/useCartSummary";
import { BillDetails } from "../features/cart/BillDetails";
import { AddressCard, type Address } from "../features/checkout/AddressCard";
import { PaymentOptions } from "../features/checkout/PaymentOptions";
import { DeliveryTime } from "../features/checkout/DeliveryTime";
import { useCreateOrder } from "../hooks/useOrders";
import { useSettings } from "../hooks/useSettings";
import { PageHeader } from "../layouts/PageHeader";
import { MobileActionBar } from "../layouts/MobileActionBar";

export default function Checkout() {
  const navigate = useNavigate();
  const user = useAuth(s => s.user)!;
  const clear = useCart(s => s.clear);
  const s = useCartSummary();
  const create = useCreateOrder();
  const [address, setAddress] = useState<Address>({ hostel: user.hostel, room: user.room });
  const [mode, setMode] = useState<PaymentMode>("upi");
  const [simulateFail, setSimulateFail] = useState(false);
  const [scheduledFor, setScheduledFor] = useState<string | undefined>();
  const settings = useSettings().data;
  const codLimit = settings?.codLimit ?? COD_LIMIT;
  const minOrder = settings?.minOrder ?? MIN_ORDER;
  // Cash on delivery only until the server says online payment (Cashfree) is connected.
  const onlineOff = !USE_MOCK && settings?.onlinePayments !== true;

  // Leaving checkout after a successful order empties the cart; don't bounce in that case.
  if (!s.lines.length && !create.isSuccess) return <Navigate to="/cart" replace />;
  if (s.blocked) return <Navigate to="/cart" replace />;

  const codReason = user.codBlocked ? "Not available on your account"
    : s.total > codLimit ? `Only for orders up to ${formatPrice(codLimit)}` : undefined;
  const onlineReason = onlineOff ? "Coming soon" : undefined;
  const payMode: PaymentMode = onlineOff ? "cod" : mode === "cod" && codReason ? "upi" : mode;
  const belowMin = minOrder > 0 && s.subtotal < minOrder;
  const cantPay = onlineOff && !!codReason;

  const place = () => create.mutate(
    { userId: user.id, lines: s.lines, address, paymentMode: payMode, scheduledFor },
    {
      onSuccess: orders => {
        clear();
        navigate(`/payment/${orders[0].groupId}`, { replace: true, state: { pay: payMode !== "cod", fail: payMode !== "cod" && simulateFail } });
      },
      onError: (e: Error) => toast.error(e.message),
    },
  );

  const placeLabel = payMode === "cod" ? `Place order · ${formatPrice(s.total)}` : `Pay ${formatPrice(s.total)}`;

  return (
    <div className="pb-24 md:pb-0">
      <PageHeader title="Checkout" sub={`${s.count} items · ${s.deptIds.length} deliver${s.deptIds.length > 1 ? "ies" : "y"}`} fallback="/cart" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <h2 className="mb-3 text-base font-bold">Deliver to</h2>
            <AddressCard value={address} onChange={setAddress} name={user.name} phone={user.phone} />
          </Card>
          <Card>
            <h2 className="mb-3 text-base font-bold">Delivery time</h2>
            <DeliveryTime value={scheduledFor} onChange={setScheduledFor} etaMinutes={settings?.etaMinutes ?? DEFAULT_ETA_MINUTES} />
          </Card>
          <Card>
            <h2 className="mb-3 text-base font-bold">Pay with</h2>
            <PaymentOptions value={payMode} onChange={setMode} codDisabledReason={codReason} onlineDisabledReason={onlineReason} />
            {cantPay && <p className="mt-3 text-xs text-danger">Online payment is unavailable and this order can't be paid in cash. Please reduce your order or try later.</p>}
            {USE_MOCK && payMode !== "cod" && (
              <label className="mt-3 flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={simulateFail} onChange={e => setSimulateFail(e.target.checked)} className="accent-[var(--color-brand)]" />
                Demo: make this payment fail
              </label>
            )}
          </Card>
        </div>

        <Card className="lg:sticky lg:top-24">
          {s.loading ? <Skeleton className="h-32 w-full" />
            : <BillDetails subtotal={s.subtotal} savings={s.savings} deliveryFee={s.deliveryFee} deliveries={s.deptIds.length} total={s.total} />}
          {scheduledFor && <p className="mt-3 rounded-lg bg-brand-soft/60 p-2.5 text-xs font-medium text-brand-dark">Scheduled for {scheduleLabel(scheduledFor)}</p>}
          {belowMin && <p className="mt-3 rounded-lg bg-warning/10 p-2.5 text-xs text-warning">Minimum order is {formatPrice(minOrder)}. Add {formatPrice(minOrder - s.subtotal)} more.</p>}
          {create.isError && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-danger/10 p-2.5 text-xs text-danger">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {create.error.message}. Your cart is safe, tap to try again.
            </p>
          )}
          <Button className="mt-4 hidden w-full md:flex" disabled={s.loading || belowMin || cantPay} loading={create.isPending} onClick={place}>{placeLabel}</Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted"><Lock className="size-3" /> Secure checkout · free cancellation before preparing</p>
        </Card>
      </div>

      <MobileActionBar>
        <Button className="w-full" disabled={s.loading || belowMin || cantPay} loading={create.isPending} onClick={place}>{placeLabel}</Button>
      </MobileActionBar>
    </div>
  );
}
