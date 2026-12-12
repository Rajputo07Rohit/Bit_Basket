import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { api, formatDateTime, formatPrice, type PaymentMode, type PaymentStatus } from "@bit/shared";
import { Badge, Card, EmptyState, type BadgeTone } from "@bit/ui";
import { PageHeader, QueryView, SearchBox, SelectSm, StatCard, Table, Td, Th } from "../components/common";

const STATUS_TONE: Record<PaymentStatus, BadgeTone> = { paid: "brand", pending: "muted", failed: "danger", refunded: "info" };
const MODE_LABEL: Record<PaymentMode, string> = { upi: "UPI / Online", card: "Card (old orders)", cod: "Cash" };

export default function Payments() {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"" | PaymentMode>("");
  const [status, setStatus] = useState<"" | PaymentStatus>("");
  const query = useQuery({ queryKey: ["orders", "payments", q], queryFn: () => api.getOrders({ q: q || undefined }) });

  const rows = useMemo(() => (query.data ?? []).filter(o => (!mode || o.paymentMode === mode) && (!status || o.paymentStatus === status)), [query.data, mode, status]);
  const sum = (s: PaymentStatus) => rows.filter(o => o.paymentStatus === s).reduce((t, o) => t + o.total, 0);
  // Cash still to collect: COD orders that are on their way or being prepared.
  const toCollect = rows.filter(o => o.paymentMode === "cod" && o.paymentStatus === "pending" && o.status !== "cancelled").reduce((t, o) => t + o.total, 0);

  return (
    <>
      <PageHeader title="Payments" description="Payment status of every order. Refunds are recorded from the order page." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Collected" value={formatPrice(sum("paid"))} />
        <StatCard label="Cash to collect" value={formatPrice(toCollect)} />
        <StatCard label="Refunded" value={formatPrice(sum("refunded"))} />
        <StatCard label="Failed" value={formatPrice(sum("failed"))} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search order number" />
        <SelectSm value={mode} onChange={e => setMode(e.target.value as PaymentMode | "")} aria-label="Method">
          <option value="">Any method</option><option value="upi">UPI / Online</option><option value="cod">Cash</option><option value="card">Card (old orders)</option>
        </SelectSm>
        <SelectSm value={status} onChange={e => setStatus(e.target.value as PaymentStatus | "")} aria-label="Payment status">
          <option value="">Any status</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="refunded">Refunded</option><option value="failed">Failed</option>
        </SelectSm>
      </div>
      <QueryView query={query} title="Couldn't load payments">
        {() => !rows.length ? <Card><EmptyState icon={CreditCard} title="No payments match" /></Card> : (
          <Table>
            <thead><tr><Th>Order</Th><Th>Date</Th><Th>Customer</Th><Th>Method</Th><Th>Status</Th><Th className="text-right">Amount</Th></tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={o.id} className="hover:bg-surface/60">
                  <Td><Link to={`/orders/${o.id}`} className="font-semibold text-brand hover:underline">{o.orderNo}</Link></Td>
                  <Td className="text-muted">{formatDateTime(o.createdAt)}</Td>
                  <Td>{o.customer?.name || "—"}</Td>
                  <Td>{MODE_LABEL[o.paymentMode]}</Td>
                  <Td><Badge tone={STATUS_TONE[o.paymentStatus]}>{o.paymentStatus}</Badge></Td>
                  <Td className="text-right font-semibold tabular-nums">{formatPrice(o.total)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </QueryView>
    </>
  );
}
