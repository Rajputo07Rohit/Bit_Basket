import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessageSquareHeart, Star } from "lucide-react";
import { api, formatDateTime, type Feedback as FeedbackT } from "@bit/shared";
import { Card, EmptyState, cn } from "@bit/ui";
import { PageHeader, QueryView, Segmented } from "../components/common";

type Show = "all" | "orders" | "general";

const Stars = ({ n }: { n: number }) => (
  <span className="inline-flex gap-0.5" aria-label={`${n} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(i => <Star key={i} className={cn("size-4", i <= n ? "fill-accent text-warning" : "text-line")} />)}
  </span>
);

export default function Feedback() {
  const [show, setShow] = useState<Show>("all");
  const q = useQuery({ queryKey: ["feedback"], queryFn: () => api.getFeedback(), refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title="Feedback" description="Ratings students give delivered orders, and anything they send from their profile."
        actions={<Segmented value={show} onChange={setShow} options={[{ value: "all", label: "All" }, { value: "orders", label: "Order ratings" }, { value: "general", label: "Messages" }]} />} />
      <QueryView query={q} title="Couldn't load feedback">
        {all => {
          const rated = all.filter(f => f.rating);
          const avg = rated.length ? rated.reduce((t, f) => t + f.rating!, 0) / rated.length : 0;
          const rows = all.filter(f => show === "all" || (show === "orders") === !!f.orderId);
          return (
            <div className="grid gap-4">
              {rated.length > 0 && (
                <Card className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <div>
                    <p className="font-display text-3xl font-bold tabular-nums">{avg.toFixed(1)}<span className="text-base font-medium text-muted"> / 5</span></p>
                    <Stars n={Math.round(avg)} />
                  </div>
                  <p className="text-sm text-muted">from {rated.length} order rating{rated.length > 1 ? "s" : ""}</p>
                  <div className="ml-auto flex gap-3 text-xs text-muted">
                    {[5, 4, 3, 2, 1].map(n => <span key={n}>{n}★ <b className="text-ink tabular-nums">{rated.filter(f => f.rating === n).length}</b></span>)}
                  </div>
                </Card>
              )}
              {rows.length ? (
                <Card className="divide-y divide-line p-0">
                  {rows.map(f => <Row key={f.id} f={f} />)}
                </Card>
              ) : <Card><EmptyState icon={MessageSquareHeart} title="No feedback yet" message="Students can rate delivered orders and send messages from their profile." /></Card>}
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

function Row({ f }: { f: FeedbackT }) {
  return (
    <div className="flex flex-col gap-1 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {f.rating ? <Stars n={f.rating} /> : <span className="rounded-full bg-info/10 px-2 py-0.5 text-xs font-medium text-info">Message</span>}
        {f.orderId && <Link to={`/orders/${f.orderId}`} className="text-sm font-semibold text-brand hover:underline">{f.orderNo}</Link>}
        <span className="ml-auto text-xs text-muted">{formatDateTime(f.at)}</span>
      </div>
      {f.message ? <p className="text-sm whitespace-pre-line">{f.message}</p> : <p className="text-sm text-muted">No comment</p>}
      {f.customer && (
        <p className="text-xs text-muted">
          {f.customer.name || "Student"}{f.customer.phone && <> · <a href={`tel:${f.customer.phone}`} className="text-brand">{f.customer.phone}</a></>}
        </p>
      )}
    </div>
  );
}
