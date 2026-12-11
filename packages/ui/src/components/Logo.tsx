import { cn } from "../cn";
import logo from "../assets/logo.png";

/** BIT Basket mark: white delivery bag with the campus clock tower on a green tile. */
export function LogoMark({ className }: { className?: string }) {
  return <img src={logo} alt="" width={36} height={36} className={cn("size-9 shrink-0", className)} />;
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
