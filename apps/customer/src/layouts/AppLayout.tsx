import { NavLink, Outlet, useLocation, Link } from "react-router-dom";
import { Home, Search, ReceiptText, User, MapPin, Clock, ShoppingBag, ChevronDown, Megaphone, Flame, Moon } from "lucide-react";
import { formatPrice } from "@bit/shared";
import { Logo, LogoMark, cn } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";
import { CartBar } from "../features/cart/CartBar";
import { cartTotals, useCart } from "../features/cart/cartStore";
import { storeEta, useSettings } from "../hooks/useSettings";

const tabs = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/search", label: "Search", icon: Search },
  { to: "/orders", label: "Orders", icon: ReceiptText },
  { to: "/profile", label: "Profile", icon: User },
];

/** Pages that are full flows and don't show the floating cart bar. */
const NO_CART_BAR = ["/cart", "/checkout", "/payment", "/p/", "/print"];

/** Shared page width: full width on phones, centred column on laptops. */
export const CONTAINER = "mx-auto w-full max-w-6xl px-4 md:px-6 lg:px-8";

const desktopLink = ({ isActive }: { isActive: boolean }) => cn(
  "flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm transition-colors",
  isActive ? "bg-brand-soft font-semibold text-brand-dark" : "text-muted hover:bg-surface hover:text-ink",
);

/** Header cart button, shown from tablet width up instead of the floating cart bar. */
function HeaderCart() {
  const { count, subtotal } = cartTotals(useCart(s => s.lines));
  return (
    <Link to="/cart" className={cn("flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold transition-all",
      count ? "bg-brand text-white shadow-float hover:bg-brand-dark" : "border border-line text-ink hover:bg-surface")}>
      <ShoppingBag className="size-4" />
      {count ? <span className="tabular-nums">{count} · {formatPrice(subtotal)}</span> : "Cart"}
    </Link>
  );
}

function SearchBox({ className }: { className?: string }) {
  return (
    <Link to="/search" className={cn("flex h-11 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-muted transition-colors hover:border-brand/40", className)}>
      <Search className="size-4 shrink-0 text-brand" /> <span className="truncate">Search “notebook”, “maggi”, “print”…</span>
    </Link>
  );
}

export function AppLayout() {
  const user = useAuth(s => s.user)!;
  const { pathname } = useLocation();
  const showMobileSearch = pathname === "/" || pathname.startsWith("/c/");
  const showCartBar = !NO_CART_BAR.some(p => pathname.startsWith(p));
  const settings = useSettings().data;
  const announcement = settings?.announcement?.trim();
  const eta = storeEta(settings);
  const mode = settings?.storeMode ?? "open";

  const delivery = (
    <Link to="/profile" className="group min-w-0" title="Change delivery address">
      <p className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-brand uppercase"><MapPin className="size-3 shrink-0" /> Deliver to</p>
      <p className="flex items-center gap-0.5 truncate text-sm font-bold">{user.hostel}, Room {user.room}<ChevronDown className="size-4 shrink-0 text-muted group-hover:text-ink" /></p>
    </Link>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-card/90 backdrop-blur-lg">
        <div className={cn(CONTAINER, "py-2.5 md:py-3")}>
          {/* Phones and small tablets */}
          <div className="flex items-center gap-2.5 md:hidden">
            <Link to="/" aria-label="BitBasket home"><LogoMark className="size-9" /></Link>
            <div className="min-w-0 flex-1">{delivery}</div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-on-accent">
              <Clock className="size-3.5" /> {mode === "closed" ? "Closed" : `${eta} min`}
            </span>
          </div>
          {showMobileSearch && <SearchBox className="mt-2.5 md:hidden" />}

          {/* Tablet landscape and laptops */}
          <div className="hidden items-center gap-4 md:flex lg:gap-5">
            <Link to="/" aria-label="BitBasket home" className="shrink-0">
              <Logo hideText className="lg:hidden" /><Logo className="max-lg:hidden" />
            </Link>
            <div className="w-44 shrink-0 border-l border-line pl-4">{delivery}</div>
            <SearchBox className="flex-1" />
            <nav className="flex shrink-0 items-center gap-1">
              <NavLink to="/" end className={desktopLink}><Home className="size-4" /><span className="max-lg:sr-only">Home</span></NavLink>
              <NavLink to="/orders" className={desktopLink}><ReceiptText className="size-4" /><span className="max-lg:sr-only">Orders</span></NavLink>
              <NavLink to="/profile" className={desktopLink} aria-label="Profile">
                <span className="grid size-7 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-dark">{user.name.charAt(0)}</span>
              </NavLink>
            </nav>
            <HeaderCart />
          </div>
        </div>
      </header>

      {mode === "closed" && (
        <div role="status" className="border-b border-danger/30 bg-danger/10">
          <p className={cn(CONTAINER, "flex items-center gap-2 py-2 text-sm font-semibold text-danger")}>
            <Moon className="size-4 shrink-0" aria-hidden /> We're closed right now. You can browse, but ordering is paused.
          </p>
        </div>
      )}
      {mode === "rush" && (
        <div role="status" className="border-b border-warning/30 bg-warning/10">
          <p className={cn(CONTAINER, "flex items-center gap-2 py-2 text-sm font-medium text-ink")}>
            <Flame className="size-4 shrink-0 text-warning" aria-hidden /> Lots of orders right now: deliveries may take up to {settings?.rushExtraMinutes ?? 0} min longer.
          </p>
        </div>
      )}
      {announcement && (
        <div role="status" className="border-b border-accent/40 bg-accent/25">
          <p className={cn(CONTAINER, "flex items-center gap-2 py-2 text-sm font-medium text-ink")}>
            <Megaphone className="size-4 shrink-0 text-warning" aria-hidden /> {announcement}
          </p>
        </div>
      )}

      <main className={cn(CONTAINER, "flex-1 py-5 md:py-8 md:pb-12", showCartBar ? "pb-[calc(var(--tabbar-h)+6rem)]" : "pb-[calc(var(--tabbar-h)+1.5rem)]")}>
        <Outlet />
      </main>

      {showCartBar && <CartBar />}

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-4 px-2">
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end}
                className={({ isActive }) => cn("flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors", isActive ? "font-bold text-brand-dark" : "text-muted")}>
                {({ isActive }) => (<>
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", isActive && "bg-brand-soft")}>
                    <Icon className="size-5" strokeWidth={isActive ? 2.4 : 2} aria-hidden />
                  </span>
                  {label}
                </>)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
