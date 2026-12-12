import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Clock, FileUp, PackageSearch } from "lucide-react";
import { DEPT_EMOJI, DEPT_TAGLINE, opensLabel } from "@bit/shared";
import { Button, EmptyState, ErrorState, Skeleton, cn } from "@bit/ui";
import { useDeptMap } from "../hooks/useDepartments";
import { useProducts } from "../hooks/useProducts";
import { ProductGrid, ProductGridSkeleton } from "../features/catalog/ProductGrid";
import { FilterChips } from "../features/catalog/FilterChips";
import { ClosedBanner } from "../features/catalog/ClosedBanner";
import { PageHeader } from "../layouts/PageHeader";
import { SortSelect, sortProducts, type Sort } from "../features/catalog/sort";

export default function Category() {
  const { slug = "" } = useParams();
  const depts = useDeptMap();
  const products = useProducts(slug);
  const [tag, setTag] = useState("all");
  const [sort, setSort] = useState<Sort>("relevance");

  const dept = depts.data?.find(d => d.slug === slug);
  const all = products.data ?? [];

  // Chips from the most common tags in this department.
  const chips = useMemo(() => {
    const counts = new Map<string, number>();
    all.forEach(p => p.tags.forEach(t => counts.set(t, (counts.get(t) ?? 0) + 1)));
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return [{ value: "all", label: "All", count: all.length }, ...top.map(([t, c]) => ({ value: t, label: t[0].toUpperCase() + t.slice(1), count: c }))];
  }, [all]);

  if (depts.data && !dept) return <Navigate to="/" replace />;

  const list = sortProducts(all.filter(p => tag === "all" || p.tags.includes(tag)), sort);

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PageHeader title={dept ? <span className="flex items-center gap-2">{DEPT_EMOJI[dept.slug]} {dept.name}</span> : <Skeleton className="h-7 w-40" />}
        sub={dept && (dept.isOpen ? DEPT_TAGLINE[dept.slug] : `Closed · ${opensLabel(dept).toLowerCase()}`)}
        right={dept?.isOpen && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-dark"><Clock className="size-3.5" />{dept.etaMinutes} min</span>} />

      {dept && !dept.isOpen && <ClosedBanner dept={dept} />}

      {dept?.slug === "print" && (
        <Link to="/print" className="flex items-center gap-3 rounded-card bg-linear-to-r from-brand to-brand-dark p-4 text-white shadow-float">
          <FileUp className="size-6 shrink-0" />
          <span className="flex-1"><span className="block font-bold">Have a PDF?</span><span className="text-xs opacity-90">Upload it and we'll print & deliver</span></span>
          <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-brand-dark">Upload</span>
        </Link>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {products.isPending ? <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-8 w-20 rounded-full" />)}</div>
          : <FilterChips label="Filter" chips={chips} value={tag} onChange={setTag} />}
        <SortSelect value={sort} onChange={setSort} />
      </div>

      {products.isError ? <ErrorState title="Couldn't load products" error={products.error} onRetry={() => products.refetch()} retrying={products.isFetching} />
        : products.isPending ? <ProductGridSkeleton count={10} />
        : list.length === 0 ? <EmptyState icon={PackageSearch} title="Nothing here yet" message="Try another filter."
            action={tag !== "all" && <Button variant="outline" onClick={() => setTag("all")}>Show all</Button>} />
        : <div className={cn(products.isFetching && "opacity-70")}><ProductGrid products={list} deptMap={depts.map} /></div>}
    </div>
  );
}
