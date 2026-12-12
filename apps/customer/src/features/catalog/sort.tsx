import type { Product } from "@bit/shared";

export type Sort = "relevance" | "price_asc" | "price_desc" | "discount";
export const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "discount", label: "Biggest discount" },
];
const off = (p: Product) => (p.mrp > p.price ? (p.mrp - p.price) / p.mrp : 0);
const sorters: Record<Sort, (a: Product, b: Product) => number> = {
  relevance: () => 0, price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price, discount: (a, b) => off(b) - off(a),
};

/** Sorted copy; out-of-stock items always go last. */
export const sortProducts = (list: Product[], sort: Sort) =>
  [...list].sort(sorters[sort]).sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0));

export function SortSelect({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
      Sort
      <select value={value} onChange={e => onChange(e.target.value as Sort)}
        className="h-8 rounded-lg border border-line bg-card px-2 text-xs text-ink outline-none focus:border-brand">
        {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
    </label>
  );
}
