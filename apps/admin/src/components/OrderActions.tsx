import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bike, XCircle } from "lucide-react";
import { api, nextStatus, ORDER_STATUS, type Order } from "@bit/shared";
import { Button, ConfirmDialog, buttonClass, type ButtonProps } from "@bit/ui";
import { useAction, useMe } from "../hooks";

const NEXT_LABEL: Partial<Record<Order["status"], string>> = {
  placed: "Accept", accepted: "Start preparing", preparing: "Mark ready",
  ready: "Send out", out_for_delivery: "Mark delivered",
};

const invalidate = [["orders"], ["dashboard"], ["products"]];

/** "Next step" button for an order, following the normal flow. Hidden when there is nothing to do. */
export function NextStatusButton({ order, size = "sm", ...rest }: { order: Order } & Omit<ButtonProps, "onClick">) {
  const me = useMe();
  const to = nextStatus(order.status);
  const m = useAction(() => api.updateOrderStatus(order.id, to!), {
    invalidate, success: o => `${o.orderNo}: ${ORDER_STATUS[o.status].label}`,
  });
  if (!to || order.status === "payment_pending") return null;
  if (me.role === "delivery" && !["out_for_delivery", "delivered"].includes(to)) return null;
  // Staff send a ready order out by picking a rider, which happens on the order page.
  if (order.status === "ready" && me.role !== "delivery" && !order.assignedTo) {
    return <Link to={`/orders/${order.id}#delivery`} className={buttonClass({ size, variant: "outline", className: `whitespace-nowrap ${rest.className ?? ""}` })}><Bike className="size-3.5" /> Assign rider</Link>;
  }
  return (
    <Button size={size} loading={m.isPending} onClick={() => m.mutate(undefined)} {...rest} className={`whitespace-nowrap ${rest.className ?? ""}`}>
      {NEXT_LABEL[order.status]} <ArrowRight className="size-3.5" />
    </Button>
  );
}

export function CancelOrderButton({ order, onDone }: { order: Order; onDone?: () => void }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const m = useAction(() => api.cancelOrder(order.id), {
    invalidate, success: `${order.orderNo} cancelled`, onSuccess: () => { setOpen(false); onDone?.(); },
  });
  if (me.role === "delivery" || ["delivered", "cancelled"].includes(order.status)) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><XCircle className="size-3.5 text-danger" /> Cancel order</Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} danger title={`Cancel ${order.orderNo}?`}
        message={<>Items go back into stock{order.paymentStatus !== "paid" ? "" : order.gatewayOrderId ? " and Cashfree sends the money back" : " and the payment is marked refunded"}. This can't be undone.</>}
        confirmLabel="Cancel order" loading={m.isPending} onConfirm={() => m.mutate(undefined)} />
    </>
  );
}
