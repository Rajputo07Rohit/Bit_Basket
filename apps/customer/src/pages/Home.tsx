import { Link } from "react-router-dom";
import { ChevronRight, FileUp, Flame, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton, SkeletonCard, ErrorState } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";
import { useDeptMap } from "../hooks/useDepartments";
import { useProducts, useStore99 } from "../hooks/useProducts";
import { useMyOrders } from "../hooks/useOrders";
import { CategoryTile } from "../features/catalog/CategoryTile";
import { ProductCard } from "../features/catalog/ProductCard";
import { GRID, ProductGridSkeleton } from "../features/catalog/ProductGrid";
import { ActiveOrderCard } from "../features/orders/ActiveOrderCard";

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** Section title with an optional "See all" link. */
function SectionHead({ title, icon, to, sub }: { title: ReactNode; icon?: ReactNode; to?: string; sub?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-bold md:text-xl">{icon}{title}</h2>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {to && <Link to={to} className="flex shrink-0 items-center text-sm font-semibold text-brand hover:underline">See all <ChevronRight className="size-4" /></Link>}
    </div>
  );
}

/** Horizontal, swipeable product row that bleeds to the screen edge on phones. */
const Rail = ({ children }: { children: ReactNode }) => (
  <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pt-0.5 pb-2 [scrollbar-width:none] md:mx-0 md:gap-4 md:px-0">{children}</div>
);
const RAIL_ITEM = "w-[9.5rem] shrink-0 snap-start sm:w-40 lg:w-48";

export default function Home() {
  const firstName = useAuth(s => s.user?.name.split(" ")[0]);
  const depts = useDeptMap();
  const products = useProducts();
  const orders = useMyOrders();
  const store99 = useStore99();

  const store99Preview = (store99.data ?? []).filter(p => p.stock > 0).slice(0, 10);
  // "Buy again": products from past delivered orders, most recent first.
  const boughtIds = [...new Set((orders.data ?? [])
    .filter(o => o.status === "delivered")
    .flatMap(o => o.items.map(i => i.productId)))];
  const buyAgain = boughtIds.map(id => products.data?.find(p => p.id === id)).filter(p => !!p).slice(0, 8);
  const deals = (products.data ?? []).filter(p => p.mrp > p.price && p.stock > 0).slice(0, 10);

  return (
    <div className="flex flex-col gap-7 md:gap-10">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-extrabold md:text-3xl">{greeting()}, {firstName} 👋</h1>
          <p className="text-sm text-muted">What do you need today?</p>
        </div>

        {orders.data && <ActiveOrderCard orders={orders.data} deptMap={depts.map} />}

        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          {/* Print hero: the most common student task, two taps from Home */}
          <Link to="/print" className="group relative overflow-hidden rounded-card bg-linear-to-br from-brand-light via-brand to-brand-dark p-5 text-white shadow-float md:p-6">
            <p className="text-xs font-semibold tracking-wide uppercase opacity-90">Print & deliver</p>
            <p className="mt-1 font-display text-xl leading-tight font-extrabold md:text-2xl">Print your notes<br />in 2 taps</p>
            <p className="mt-1 max-w-[13rem] text-sm opacity-90 sm:max-w-none">From ₹2 a page · at your door in 30 min</p>
            <span className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-brand-dark transition-transform group-hover:translate-x-0.5">
              <FileUp className="size-4" /> Upload PDF
            </span>
            <span aria-hidden className="pointer-events-none absolute -right-5 -bottom-6 text-[5.5rem] leading-none opacity-95 transition-transform group-hover:-rotate-6 sm:text-[7rem] md:text-[8rem]">🖨️</span>
          </Link>

          <Link to="/store-99" className="group relative hidden overflow-hidden rounded-card bg-accent p-6 text-on-accent md:block">
            <p className="text-xs font-semibold tracking-wide uppercase opacity-80">Pocket-friendly</p>
            <p className="mt-1 font-display text-2xl leading-tight font-extrabold">Everything<br />under ₹99</p>
            <p className="mt-1 text-sm">Snacks, stationery, chai and more</p>
            <span className="mt-4 inline-flex items-center gap-1 rounded-xl bg-on-accent px-4 py-2 text-sm font-bold text-accent">Shop ₹99 Store <ChevronRight className="size-4" /></span>
            <span aria-hidden className="pointer-events-none absolute -right-2 -bottom-10 font-display text-[9rem] leading-none font-black opacity-15">99</span>
          </Link>
        </div>
      </div>

      <section>
        <SectionHead title="Shop by department" />
        {depts.isError ? <ErrorState title="Couldn't load departments" error={depts.error} onRetry={() => depts.refetch()} retrying={depts.isFetching} />
          : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
              {depts.isPending
                ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-card md:h-40" />)
                : depts.data.map(d => <CategoryTile key={d.id} dept={d} />)}
            </div>
          )}
      </section>

      {!store99.isError && (store99.isPending || store99Preview.length > 0) && (
        <section>
          <SectionHead to="/store-99" sub="Everything at ₹99 or less"
            title={<><span className="rounded-lg bg-accent px-1.5 py-0.5 text-base font-black text-on-accent">₹99</span> Store</>} />
          <Rail>
            {store99.isPending
              ? Array.from({ length: 5 }, (_, i) => <div key={i} className={RAIL_ITEM}><SkeletonCard /></div>)
              : store99Preview.map(p => <ProductCard key={p.id} product={p} dept={depts.map[p.departmentId]} className={RAIL_ITEM} />)}
          </Rail>
        </section>
      )}

      {buyAgain.length > 0 && (
        <section>
          <SectionHead title="Buy again" icon={<RotateCcw className="size-5 text-brand" />} to="/orders" sub="One tap to reorder your usuals" />
          <Rail>
            {buyAgain.map(p => <ProductCard key={p.id} product={p} dept={depts.map[p.departmentId]} className={RAIL_ITEM} />)}
          </Rail>
        </section>
      )}

      <section>
        <SectionHead title="Exam season deals" icon={<Flame className="size-5 text-food" />} sub="Up to 15% off on study essentials" />
        {products.isError ? <ErrorState title="Couldn't load products" error={products.error} onRetry={() => products.refetch()} retrying={products.isFetching} />
          : products.isPending ? <ProductGridSkeleton count={5} />
          : <div className={GRID}>{deals.map(p => <ProductCard key={p.id} product={p} dept={depts.map[p.departmentId]} />)}</div>}
      </section>
    </div>
  );
}
