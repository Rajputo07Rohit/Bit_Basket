import { useId } from "react";
import { cn } from "../cn";

/** BIT Basket mark: green tile, white basket, yellow handles. Colours come from theme tokens. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "var(--color-brand-light)" }} />
          <stop offset="1" style={{ stopColor: "var(--color-brand-dark)" }} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${id})`} />
      <path d="M14.5 16.5 18 10M25.5 16.5 22 10" fill="none" stroke="var(--color-accent)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M8.5 16.5h23l-2.4 11.6a3 3 0 0 1-2.94 2.4H13.84a3 3 0 0 1-2.94-2.4L8.5 16.5Z" fill="white" />
      <path d="M15.5 21v5M20 21v5M24.5 21v5" fill="none" stroke="var(--color-brand)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Mark + wordmark. `sub` adds a small label such as "Admin". */
export function Logo({ className, markClassName, sub, hideText }: {
  className?: string; markClassName?: string; sub?: string; hideText?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className={markClassName} />
      {!hideText && (
        <span className="font-display text-lg leading-none font-extrabold tracking-tight">
          <span className="text-brand">BIT</span> Basket
          {sub && <span className="ml-1.5 align-middle text-xs font-semibold text-muted">{sub}</span>}
        </span>
      )}
    </span>
  );
}
