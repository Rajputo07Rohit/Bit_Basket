import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Clock3, Search as SearchIcon, SearchX, TrendingUp, X } from "lucide-react";
import { DEPT_EMOJI } from "@bit/shared";
import { EmptyState, ErrorState } from "@bit/ui";
import { useProducts } from "../hooks/useProducts";
import { useDeptMap } from "../hooks/useDepartments";
import { useDebounce } from "../hooks/useDebounce";
import { GRID, ProductGridSkeleton } from "../features/catalog/ProductGrid";
import { ProductCard } from "../features/catalog/ProductCard";
import { SortSelect, sortProducts, type Sort } from "../features/catalog/sort";

const RECENT_KEY = "bitbasket-recent-searches";
const POPULAR = ["notebook", "pen", "maggi", "print", "calculator", "coffee", "detergent", "binding"];

const loadRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); } catch { return []; } };
const saveRecent = (list: string[]) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ } };

export default function Search() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const [recent, setRecent] = useState(loadRecent);
  const inputRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<Sort>("relevance");
  const q = useDebounce(text.trim(), 300);
  const results = useProducts(undefined, q || undefined);
  const depts = useDeptMap();

  // Keep the URL in sync so results are shareable and survive refresh.
  useEffect(() => { setParams(q ? { q } : {}, { replace: true }); }, [q, setParams]);

  // Remember a search once it has produced results.
  useEffect(() => {
    if (q.length < 2 || !results.data?.length) return;
    setRecent(r => { const next = [q, ...r.filter(x => x !== q)].slice(0, 6); saveRecent(next); return next; });
  }, [q, results.data]);

  const sorted = useMemo(() => sortProducts(results.data ?? [], sort), [results.data, sort]);
  // Relevance keeps results grouped by department; a price sort shows one list across departments.
  const grouped = useMemo(() => sort === "relevance"
    ? (depts.data ?? []).map(d => ({ dept: d, items: sorted.filter(p => p.departmentId === d.id) })).filter(g => g.items.length)
    : [], [sorted, depts.data, sort]);

  const pick = (term: string) => { setText(term); inputRef.current?.focus(); };

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-[3.6rem] z-10 -mx-4 bg-surface/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0">
        <label className="flex h-12 items-center gap-2 rounded-2xl border-2 border-brand/30 bg-card px-4 shadow-card focus-within:border-brand">
          <SearchIcon className="size-5 shrink-0 text-brand" />
          <input ref={inputRef} autoFocus value={text} onChange={e => setText(e.target.value)} enterKeyHint="search"
            placeholder="Search notebooks, maggi, prints…" aria-label="Search products"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
          {text && <button type="button" onClick={() => pick("")} aria-label="Clear search" className="grid size-7 place-items-center rounded-full bg-surface text-muted hover:text-ink"><X className="size-4" /></button>}
        </label>
      </div>

      {!q ? (
        <div className="flex flex-col gap-6">
          {recent.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-base font-bold"><Clock3 className="size-4 text-muted" /> Recent</h2>
                <button type="button" onClick={() => { setRecent([]); saveRecent([]); }} className="text-xs font-semibold text-muted hover:text-danger">Clear</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recent.map(r => <button key={r} type="button" onClick={() => pick(r)} className="rounded-full border border-line bg-card px-3 py-1.5 text-sm hover:border-brand/40">{r}</button>)}
              </div>
            </section>
          )}
          <section>
            <h2 className="mb-2 flex items-center gap-1.5 text-base font-bold"><TrendingUp className="size-4 text-brand" /> Popular on campus</h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR.map(t => <button key={t} type="button" onClick={() => pick(t)} className="rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand-dark hover:bg-brand-soft/70">{t}</button>)}
            </div>
          </section>
        </div>
      ) : results.isError ? (
        <ErrorState title="Search failed" error={results.error} onRetry={() => results.refetch()} retrying={results.isFetching} />
      ) : results.isPending ? (
        <ProductGridSkeleton count={6} />
      ) : sorted.length === 0 ? (
        <EmptyState icon={SearchX} title={`No results for “${q}”`} message="Check the spelling or try something more general, like “pen” or “snacks”." />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">{results.data.length} result{results.data.length > 1 ? "s" : ""} for <b className="text-ink">“{q}”</b></p>
            <SortSelect value={sort} onChange={setSort} />
          </div>
          {sort !== "relevance" && <div className={GRID}>{sorted.map(p => <ProductCard key={p.id} product={p} dept={depts.map[p.departmentId]} />)}</div>}
          {grouped.map(({ dept, items }) => (
            <section key={dept.id}>
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold">{DEPT_EMOJI[dept.slug]} {dept.name}
                <span className="text-xs font-medium text-muted">{items.length}</span>
                {!dept.isOpen && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Closed</span>}
              </h2>
              <div className={GRID}>{items.map(p => <ProductCard key={p.id} product={p} dept={dept} />)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
