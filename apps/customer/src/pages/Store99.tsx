import { useMemo, useState } from "react";
import { PackageSearch, Clock } from "lucide-react";
import { STORE_99_MAX_PRICE, formatPrice, type Product } from "@bit/shared";
import { Button, EmptyState, ErrorState, Skeleton, cn } from "@bit/ui";
import { useStore99 } from "../hooks/useProducts";
import { useDeptMap } from "../hooks/useDepartments";
import { ProductGrid, ProductGridSkeleton } from "../features/catalog/ProductGrid";
import { FilterChips } from "../features/catalog/FilterChips";

type Sort = "popular" | "price_asc" | "price_desc" | "discount";

const SORTS: { value: Sort; label: string }[] = [
  { value: "popular", label: "Popular" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "discount", label: "Biggest discount" },
];

const discount = (p: Product) => (p.mrp > p.price ? (p.mrp - p.price) / p.mrp : 0);
const sorters: Record<Sort, (a: Product, b: Product) => number> = {
  popular: () => 0,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price,
  discount: (a, b) => discount(b) - discount(a),
};

export default function Store99() {
  const products = useStore99();
  const depts = useDeptMap();
  const [dept, setDept] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("popular");

  const all = products.data ?? [];
  const chips = useMemo(() => [
    { value: "all", label: "All", count: all.length },
    ...(depts.data ?? [])
      .map(d => ({ value: d.id, label: d.name, count: all.filter(p => p.departmentId === d.id).length }))
      .filter(c => c.count > 0),
  ], [all, depts.data]);

  const list = all
    .filter(p => dept === "all" || p.departmentId === dept)
    .sort(sorters[sort])
    // Out-of-stock items always go last.
    .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0));

  const selected = dept !== "all" ? depts.map[dept] : undefined;

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-card bg-accent p-5 text-on-accent md:p-8">
        <p className="text-xs font-semibold tracking-wide uppercase opacity-80">Pocket-friendly picks</p>
        <h1 className="mt-1 flex items-baseline gap-2 text-2xl font-bold md:text-4xl">
          <span className="text-4xl md:text-6xl">₹99</span> Store
        </h1>
        <p className="mt-1 text-sm md:text-base">Everything at {formatPrice(STORE_99_MAX_PRICE)} or less, delivered to your room.</p>
        <div className="mt-3 h-5">
          {products.isPending ? <Skeleton className="h-5 w-24 bg-on-accent/15" />
            : products.data && <span className="rounded-full bg-on-accent px-2.5 py-1 text-xs font-semibold text-accent">{all.length} items</span>}
        </div>
        <span aria-hidden className="pointer-events-none absolute -right-4 -bottom-10 text-[8rem] leading-none font-black opacity-10 md:-bottom-16 md:text-[14rem]">99</span>
      </section>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {products.isPending || depts.isPending
          ? <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-8 w-20 rounded-full" />)}</div>
          : <FilterChips label="Department" chips={chips} value={dept} onChange={setDept} />}
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
          Sort
          <select value={sort} onChange={e => setSort(e.target.value as Sort)}
            className="h-8 rounded-lg border border-line bg-card px-2 text-xs text-ink outline-none focus:border-brand">
            {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {selected && !selected.isOpen && (
        <div className="flex items-center gap-2 rounded-card border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
          <Clock className="size-4 shrink-0" /> {selected.name} is closed right now · opens {selected.opensAt}. You can browse, but not add to cart.
        </div>
      )}

      {/* Results */}
      {products.isError ? (
        <ErrorState title="Couldn't load the ₹99 Store" error={products.error} onRetry={() => products.refetch()} retrying={products.isFetching} />
      ) : products.isPending ? (
        <ProductGridSkeleton count={10} />
      ) : list.length === 0 ? (
        <EmptyState icon={PackageSearch} title="Nothing here yet"
          message={selected ? `No ${selected.name.toLowerCase()} items under ₹99 right now.` : "Check back soon for new ₹99 picks."}
          action={dept !== "all" && <Button variant="outline" onClick={() => setDept("all")}>Show all</Button>} />
      ) : (
        <div className={cn(products.isFetching && "opacity-70 transition-opacity")}>
          <ProductGrid products={list} deptMap={depts.map} />
        </div>
      )}
    </div>
  );
}
