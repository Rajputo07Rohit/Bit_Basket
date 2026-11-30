import { formatPrice } from "@bit/shared";

export function BillDetails({ subtotal, savings, deliveryFee, deliveries, total }: {
  subtotal: number; savings: number; deliveryFee: number; deliveries: number; total: number;
}) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <h2 className="mb-1 text-base font-bold">Bill details</h2>
      <Row label="Item total" value={formatPrice(subtotal + savings)} />
      {savings > 0 && <Row label="Discount" value={`− ${formatPrice(savings)}`} className="text-brand-dark" />}
      <Row label={`Delivery fee${deliveries > 1 ? ` (${deliveries} deliveries)` : ""}`} value={formatPrice(deliveryFee)} />
      <div className="mt-1 flex justify-between border-t border-dashed border-line pt-2 font-display text-base font-extrabold">
        <span>To pay</span><span className="tabular-nums">{formatPrice(total)}</span>
      </div>
      {savings > 0 && (
        <p className="mt-1 rounded-lg bg-brand-soft px-3 py-2 text-center text-xs font-semibold text-brand-dark">🎉 You're saving {formatPrice(savings)} on this order</p>
      )}
    </div>
  );
}

const Row = ({ label, value, className }: { label: string; value: string; className?: string }) => (
  <div className={`flex justify-between gap-3 ${className ?? ""}`}><span className="text-muted">{label}</span><span className="font-medium tabular-nums">{value}</span></div>
);
