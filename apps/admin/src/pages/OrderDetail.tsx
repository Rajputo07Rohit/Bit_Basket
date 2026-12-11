import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bike, Phone, ReceiptIndianRupee } from "lucide-react";
import { api, formatDateTime, formatPrice, ORDER_STATUS } from "@bit/shared";
import { Badge, Button, Card, CardHeader, ConfirmDialog, StatusBadge, buttonClass } from "@bit/ui";
import { DeptBadge, PageHeader, QueryView, SelectSm } from "../components/common";
import { CancelOrderButton, NextStatusButton } from "../components/OrderActions";
import { useAction, useDeptMap, useMe, useStaffList } from "../hooks";

export default function OrderDetail() {
  const { id = "" } = useParams();
  const me = useMe();
  const depts = useDeptMap();
  const q = useQuery({ queryKey: ["orders", id], queryFn: () => api.getOrder(id), refetchInterval: 15_000 });
  const staff = useStaffList();
  const riders = (staff.data ?? []).filter(s => s.role === "delivery" && s.isActive);
  const [rider, setRider] = useState("");
  const [refundOpen, setRefundOpen] = useState(false);

  const assign = useAction((staffId: string) => api.assignDelivery(id, staffId), {
    invalidate: [["orders"]], success: o => `${o.orderNo} assigned`, onSuccess: () => setRider(""),
  });
  const refund = useAction(() => api.refundOrder(id), {
    invalidate: [["orders"], ["dashboard"]], success: o => (o.refund === "sent" ? "Refund sent through Cashfree" : o.refund ? "Refund saved, but Cashfree hasn't accepted it yet" : "Marked as refunded"), onSuccess: () => setRefundOpen(false),
  });

  return (
    <>
      <Link to="/orders" className={buttonClass({ variant: "ghost", size: "sm", className: "mb-2 -ml-2" })}><ArrowLeft className="size-4" /> Orders</Link>
      <QueryView query={q} title="Couldn't load this order">
        {o => {
          const assigned = staff.data?.find(s => s.id === o.assignedTo);
          const canAssign = me.role !== "delivery" && !["delivered", "cancelled", "payment_pending"].includes(o.status);
          const canRefund = (me.role === "super_admin" || me.role === "manager") && o.paymentStatus === "paid"
            && (o.paymentMode !== "cod" || o.status === "delivered");
          return (
            <>
              <PageHeader title={`Order ${o.orderNo}`} description={`Placed ${formatDateTime(o.createdAt)}`}
                actions={<><CancelOrderButton order={o} /><NextStatusButton order={o} size="md" /></>} />

              <div className="grid gap-4 lg:grid-cols-3">
                <div className="flex flex-col gap-4 lg:col-span-2">
                  <Card>
                    <CardHeader title="Items" action={<div className="flex gap-1.5"><DeptBadge dept={depts.get(o.departmentId)} /><StatusBadge status={o.status} /></div>} />
                    <ul className="divide-y divide-line">
                      {o.items.map(i => (
                        <li key={i.productId + i.name} className="flex items-start justify-between gap-3 py-2 text-sm">
                          <span><span className="font-semibold">{i.qty}×</span> {i.name}</span>
                          <span className="tabular-nums">{formatPrice(i.price * i.qty)}</span>
                        </li>
                      ))}
                    </ul>
                    <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                      <div className="flex justify-between text-muted"><dt>Subtotal</dt><dd className="tabular-nums">{formatPrice(o.subtotal)}</dd></div>
                      <div className="flex justify-between text-muted"><dt>Delivery</dt><dd className="tabular-nums">{formatPrice(o.deliveryFee)}</dd></div>
                      <div className="flex justify-between font-bold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(o.total)}</dd></div>
                    </dl>
                  </Card>

                  <Card>
                    <CardHeader title="Timeline" />
                    <ol className="relative ml-2 border-l border-line">
                      {o.statusHistory.map((h, i) => (
                        <li key={i} className="mb-3 ml-4 last:mb-0">
                          <span className={`absolute -left-1.5 mt-1 size-3 rounded-full border-2 border-card ${h.status === "cancelled" ? "bg-danger" : "bg-brand"}`} />
                          <p className="text-sm font-medium">{ORDER_STATUS[h.status].label}</p>
                          <p className="text-xs text-muted">{formatDateTime(h.at)}</p>
                        </li>
                      ))}
                    </ol>
                  </Card>
                </div>

                <div className="flex flex-col gap-4">
                  <Card>
                    <CardHeader title="Customer" />
                    <p className="font-semibold">{o.customer?.name || "Name not set"}</p>
                    {o.customer?.email && <p className="text-sm text-muted">{o.customer.email}</p>}
                    {o.customer?.phone && (
                      <a href={`tel:${o.customer.phone}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand"><Phone className="size-3.5" /> {o.customer.phone}</a>
                    )}
                    <p className="mt-3 text-sm">{o.address.hostel}, room {o.address.room}</p>
                    {o.slot && <p className="text-sm text-muted">Delivery slot {o.slot}</p>}
                  </Card>

                  <Card id="delivery">
                    <CardHeader title="Delivery" />
                    {assigned ? <p className="flex items-center gap-2 text-sm"><Bike className="size-4 text-brand" /> {assigned.name} · <a className="text-brand" href={`tel:${assigned.phone}`}>{assigned.phone}</a></p>
                      : <p className="text-sm text-muted">No rider assigned yet.</p>}
                    {canAssign && (
                      <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (rider) assign.mutate(rider); }}>
                        <SelectSm value={rider} onChange={e => setRider(e.target.value)} aria-label="Rider" className="min-w-0 flex-1">
                          <option value="">{assigned ? "Reassign to…" : "Choose rider…"}</option>
                          {riders.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </SelectSm>
                        <Button type="submit" size="sm" disabled={!rider} loading={assign.isPending}>Assign</Button>
                      </form>
                    )}
                    {canAssign && o.status === "ready" && <p className="mt-2 text-xs text-muted">Assigning a ready order marks it out for delivery.</p>}
                  </Card>

                  <Card>
                    <CardHeader title="Payment" />
                    <div className="flex items-center gap-2 text-sm">
                      <span className="uppercase">{o.paymentMode}</span>
                      <Badge tone={o.paymentStatus === "paid" ? "brand" : o.paymentStatus === "failed" ? "danger" : o.paymentStatus === "refunded" ? "info" : "muted"}>{o.paymentStatus}</Badge>
                    </div>
                    {o.refund === "pending" && <p className="mt-2 text-xs text-warning">Cashfree hasn't accepted the refund yet. It's retried every 10 minutes.</p>}
                    {o.refund === "sent" && <p className="mt-2 text-xs text-muted">Cashfree is sending the money back (usually 3–5 days).</p>}
                    {o.refund === "failed" && <p className="mt-2 text-xs text-danger">Cashfree refused the refund. Refund it from the Cashfree dashboard.</p>}
                    {canRefund && (
                      <>
                        <Button variant="outline" size="sm" className="mt-3" onClick={() => setRefundOpen(true)}><ReceiptIndianRupee className="size-3.5" /> {o.gatewayOrderId ? "Refund" : "Mark refunded"}</Button>
                        <ConfirmDialog open={refundOpen} onOpenChange={setRefundOpen} title={`Refund ${formatPrice(o.total)}?`}
                          message={o.gatewayOrderId ? "Cashfree sends the money back to the student's UPI or card. This can't be undone." : "Records the refund on this order. Send the money back in cash or by UPI."} confirmLabel={o.gatewayOrderId ? "Send refund" : "Mark refunded"}
                          loading={refund.isPending} onConfirm={() => refund.mutate(undefined)} />
                      </>
                    )}
                  </Card>
                </div>
              </div>
            </>
          );
        }}
      </QueryView>
    </>
  );
}
