import { Banknote, Smartphone, Check } from "lucide-react";
import type { PaymentMode } from "@bit/shared";
import { cn } from "@bit/ui";

/** Two ways to pay: online through Cashfree (UPI first; its page also takes cards) or cash. */
const OPTIONS: { value: PaymentMode; title: string; sub: string; icon: typeof Banknote }[] = [
  { value: "upi", title: "UPI / Online", sub: "Google Pay, PhonePe, Paytm or any UPI app", icon: Smartphone },
  { value: "cod", title: "Cash on delivery", sub: "Pay when it arrives", icon: Banknote },
];

export function PaymentOptions({ value, onChange, codDisabledReason, onlineDisabledReason }: {
  value: PaymentMode; onChange: (v: PaymentMode) => void; codDisabledReason?: string; onlineDisabledReason?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Payment method" className="flex flex-col gap-2">
      {OPTIONS.map(({ value: v, title, sub, icon: Icon }) => {
        const active = v === value;
        const reason = v === "cod" ? codDisabledReason : onlineDisabledReason;
        const disabled = !!reason;
        return (
          <button key={v} type="button" role="radio" aria-checked={active} disabled={disabled} onClick={() => onChange(v)}
            className={cn("flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors",
              active ? "border-brand bg-brand-soft/60" : "border-line bg-card hover:border-brand/40",
              disabled && "cursor-not-allowed opacity-50")}>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", active ? "bg-brand text-white" : "bg-surface text-muted")}><Icon className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">{title}</span>
              <span className="block text-xs text-muted">{reason ?? sub}</span>
            </span>
            <span className={cn("grid size-5 place-items-center rounded-full border-2", active ? "border-brand bg-brand text-white" : "border-line")}>
              {active && <Check className="size-3" strokeWidth={4} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
