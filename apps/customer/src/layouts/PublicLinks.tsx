import { Link } from "react-router-dom";
import { cn } from "@bit/ui";

const LINKS = [
  ["/price-list", "Products & prices"], ["/contact", "Contact us"], ["/terms", "Terms & Conditions"],
  ["/refunds", "Refunds & Cancellations"], ["/privacy", "Privacy"],
] as const;

/** Links to the pages anyone can open without logging in. */
export function PublicLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="About BitBasket" className={cn("flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted", className)}>
      {LINKS.map(([to, label]) => <Link key={to} to={to} className="hover:text-ink hover:underline">{label}</Link>)}
    </nav>
  );
}
