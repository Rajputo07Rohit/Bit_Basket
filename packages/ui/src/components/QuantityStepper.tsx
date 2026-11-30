import { Minus, Plus } from "lucide-react";
import { cn } from "../cn";

export interface QuantityStepperProps {
  qty: number;
  onAdd: () => void;
  onDec: () => void;
  max?: number;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

/** One tap "Add" at 0, then − qty +. */
export function QuantityStepper({ qty, onAdd, onDec, max = Infinity, disabled, size = "sm", className }: QuantityStepperProps) {
  const h = size === "sm" ? "h-8 text-xs min-w-[4.25rem]" : "h-11 text-sm min-w-28";
  if (qty <= 0) {
    return (
      <button type="button" onClick={onAdd} disabled={disabled}
        className={cn(h, "inline-flex items-center justify-center gap-1 rounded-lg border border-brand bg-card px-2.5 font-bold tracking-wide text-brand shadow-card transition-all",
          "hover:bg-brand-soft active:scale-95 disabled:border-line disabled:text-muted disabled:shadow-none disabled:pointer-events-none", className)}>
        <Plus className="size-3.5" strokeWidth={3} aria-hidden /> ADD
      </button>
    );
  }
  return (
    <div className={cn(h, "inline-flex items-center justify-between rounded-lg bg-brand font-bold text-white shadow-card", className)}>
      <button type="button" onClick={onDec} aria-label="Remove one" className="grid h-full w-7 place-items-center rounded-l-lg transition-colors hover:bg-brand-dark active:scale-90">
        <Minus className="size-3.5" strokeWidth={3} />
      </button>
      <span aria-live="polite" className="px-1 tabular-nums">{qty}</span>
      <button type="button" onClick={onAdd} disabled={disabled || qty >= max} aria-label="Add one"
        className="grid h-full w-7 place-items-center rounded-r-lg transition-colors hover:bg-brand-dark active:scale-90 disabled:opacity-50">
        <Plus className="size-3.5" strokeWidth={3} />
      </button>
    </div>
  );
}
