import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bike, CalendarClock, CheckCircle2, Phone, UserCheck } from "lucide-react";
import { api, formatPrice, formatTime, scheduleLabel, timeAgo, type Order, type Staff } from "@bit/shared";
import { Badge, Button, Card, CardHeader, EmptyState, StatusBadge } from "@bit/ui";
import { DeptBadge, PageHeader, QueryView, SelectSm } from "../components/common";
import { NextStatusButton } from "../components/OrderActions";
import { useAction, useDeptMap, useMe, useStaffList } from "../hooks";

export default function Delivery() {
  const me = useMe();
  return me.role === "delivery" ? <MyDeliveries /> : <Dispatch />;
}

/** Riders: their own orders to pick up and hand over. */
function MyDeliveries() {
  const q = useQuery({ queryKey: ["orders", "mine-delivery"], queryFn: () => api.getOrders({ status: ["ready", "out_for_delivery"] }), refetchInterval: 15_000 });
  return (
    <>
      <PageHeader title="My deliveries" description="Orders assigned to you. Updates every 15 seconds." />
      <QueryView query={q} title="Couldn't load your deliveries">
        {orders => !orders.length ? <Card><EmptyState icon={CheckCircle2} title="Nothing to deliver" message="New orders show up here when they're assigned to you." /></Card> : (
          <div className="grid gap-3 md:grid-cols-2">{orders.map(o => <DeliveryCard key={o.id} order={o} />)}</div>
        )}
      </QueryView>
    </>
  );
}

function DeliveryCard({ order: o, rider }: { order: Order; rider?: Staff }) {
  const depts = useDeptMap();
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Link to={`/orders/${o.id}`} className="font-semibold text-brand hover:underline">{o.orderNo}</Link>
        <StatusBadge status={o.status} />
      </div>
      <p className="text-base font-semibold">{o.address.hostel}, room {o.address.room}</p>
      <p className="text-sm text-muted">{o.items.reduce((t, i) => t + i.qty, 0)} items · <DeptBadge dept={depts.get(o.departmentId)} /></p>
      <When order={o} />
      {o.customer && (
        <p className="flex items-center gap-2 text-sm">{o.customer.name}
          {o.customer.phone && <a href={`tel:${o.customer.phone}`} className="inline-flex items-center gap-1 font-semibold text-brand"><Phone className="size-3.5" /> Call</a>}
        </p>
      )}
      {o.paymentMode === "cod" && o.paymentStatus === "pending" && <Badge tone="warning" className="self-start">Collect {formatPrice(o.total)} in cash</Badge>}
      {rider && <p className="text-xs text-muted">Rider: {rider.name}</p>}
      <div className="mt-1 flex justify-end"><NextStatusButton order={o} size="md" /></div>
    </Card>
  );
}

/** Staff: ready orders waiting for a rider, and what each rider is carrying. */
function Dispatch() {
  const q = useQuery({ queryKey: ["orders", "dispatch"], queryFn: () => api.getOrders({ status: ["ready", "out_for_delivery"] }), refetchInterval: 15_000 });
  const staff = useStaffList();
  const riders = (staff.data ?? []).filter(s => s.role === "delivery" && s.isActive);
  const byId = new Map((staff.data ?? []).map(s => [s.id, s]));

  return (
    <>
      <PageHeader title="Delivery" description="Assign ready orders to riders and see who's carrying what." />
      <QueryView query={q} title="Couldn't load deliveries">
        {orders => {
          const waiting = orders.filter(o => o.status === "ready" && !o.assignedTo).reverse();
          const out = orders.filter(o => !(o.status === "ready" && !o.assignedTo));
          return (
            <div className="grid gap-4 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <h2 className="mb-2 text-sm font-semibold">Ready, needs a rider <Badge tone="muted">{waiting.length}</Badge></h2>
                {waiting.length ? (
                  <div className="grid gap-3 md:grid-cols-2">{waiting.map(o => <AssignCard key={o.id} order={o} riders={riders} />)}</div>
                ) : <Card><EmptyState icon={CheckCircle2} title="No orders waiting" className="py-8" /></Card>}
                <h2 className="mt-6 mb-2 text-sm font-semibold">On the way <Badge tone="muted">{out.length}</Badge></h2>
                {out.length ? (
                  <div className="grid gap-3 md:grid-cols-2">{out.map(o => <DeliveryCard key={o.id} order={o} rider={byId.get(o.assignedTo ?? "")} />)}</div>
                ) : <Card><EmptyState icon={Bike} title="Nothing out for delivery" className="py-8" /></Card>}
              </div>
              <Card className="self-start">
                <CardHeader title="Riders" />
                {riders.length ? (
                  <ul className="divide-y divide-line">
                    {riders.map(r => {
                      const load = out.filter(o => o.assignedTo === r.id).length;
                      return (
                        <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span><span className="block font-medium">{r.name}</span><a href={`tel:${r.phone}`} className="text-xs text-brand">{r.phone}</a></span>
                          <Badge tone={load ? "warning" : "brand"}>{load ? `${load} on the way` : "Free"}</Badge>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="text-sm text-muted">No active riders. Add them on the Staff page.</p>}
              </Card>
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

/** Scheduled slot and/or the promised delivery time. */
function When({ order: o }: { order: Order }) {
  if (!o.scheduledFor && !o.etaAt && !o.slot) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
      {o.scheduledFor ? <span className="flex items-center gap-1 font-semibold text-info"><CalendarClock className="size-3.5" /> {scheduleLabel(o.scheduledFor)}</span>
        : o.slot && <span className="text-muted">Slot {o.slot}</span>}
      {o.etaAt && <span className={new Date(o.etaAt).getTime() < Date.now() ? "font-semibold text-danger" : "text-muted"}>Due by {formatTime(o.etaAt)}</span>}
    </p>
  );
}

function AssignCard({ order: o, riders }: { order: Order; riders: Staff[] }) {
  const depts = useDeptMap();
  const me = useMe();
  const [rider, setRider] = useState("");
  const m = useAction((staffId: string) => api.assignDelivery(o.id, staffId), {
    invalidate: [["orders"]], success: (x, staffId) => staffId === me.id ? `${x.orderNo} is yours to deliver` : `${x.orderNo} is out for delivery`,
  });
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Link to={`/orders/${o.id}`} className="font-semibold text-brand hover:underline">{o.orderNo}</Link>
        <span className="text-xs text-muted">ready {timeAgo(o.statusHistory.at(-1)?.at ?? o.createdAt)}</span>
      </div>
      <p className="text-sm">{o.address.hostel}, room {o.address.room}</p>
      <When order={o} />
      <DeptBadge dept={depts.get(o.departmentId)} />
      <form className="mt-1 flex gap-2" onSubmit={e => { e.preventDefault(); if (rider) m.mutate(rider); }}>
        <SelectSm value={rider} onChange={e => setRider(e.target.value)} aria-label={`Rider for ${o.orderNo}`} className="min-w-0 flex-1">
          <option value="">Choose rider…</option>
          {riders.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </SelectSm>
        <Button type="submit" size="sm" disabled={!rider} loading={m.isPending && m.variables === rider}>Send out</Button>
      </form>
      <Button variant="outline" size="sm" className="self-start" loading={m.isPending && m.variables === me.id} onClick={() => m.mutate(me.id)}>
        <UserCheck className="size-3.5" /> Assign to me
      </Button>
    </Card>
  );
}
