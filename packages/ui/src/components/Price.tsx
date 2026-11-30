import { formatPrice } from "@bit/shared/format";
import { cn } from "../cn";

/** Prices are in paise. Shows the MRP struck through when there is a discount. */
export const Price = ({ price, mrp, className, size = "sm" }: { price: number; mrp?: number; className?: string; size?: "sm" | "lg" }) => (
  <span className={cn("inline-flex items-baseline gap-1.5", className)}>
    <span className={cn("font-display font-bold text-ink", size === "lg" ? "text-2xl" : "text-sm")}>{formatPrice(price)}</span>
    {mrp != null && mrp > price && (
      <>
        <s className="text-xs text-muted">{formatPrice(mrp)}</s>
        {size === "lg" && <span className="text-xs font-semibold text-brand">{Math.round((1 - price / mrp) * 100)}% off</span>}
      </>
    )}
  </span>
);
