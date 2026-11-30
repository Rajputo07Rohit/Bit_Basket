import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { formatPrice, productEmoji } from "@bit/shared";
import { cartTotals, useCart } from "./cartStore";

const emojiOf = (name: string) => productEmoji(name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));

/** Floating cart summary on phones: one tap to the cart from anywhere. */
export function CartBar() {
  const lines = useCart(s => s.lines);
  const { count, subtotal } = cartTotals(lines);
  if (!count) return null;
  return (
    <div className="fixed inset-x-0 bottom-[4.5rem] z-20 mx-auto max-w-xl px-3 pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link to="/cart" className="flex items-center gap-3 rounded-2xl bg-brand py-2.5 pr-3 pl-2.5 text-white shadow-float transition-transform active:scale-[0.98]">
        <span className="flex -space-x-2">
          {lines.slice(0, 3).map(l => (
            <span key={l.productId} className="grid size-9 place-items-center rounded-full border-2 border-brand bg-card text-lg">{emojiOf(l.name)}</span>
          ))}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-bold">{count} item{count > 1 ? "s" : ""}</span>
          <span className="text-xs opacity-90">{formatPrice(subtotal)}</span>
        </span>
        <span className="flex items-center gap-0.5 rounded-xl bg-white/15 px-3 py-2 text-sm font-bold">View cart <ChevronRight className="size-4" /></span>
      </Link>
    </div>
  );
}
