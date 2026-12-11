import { DEPT_EMOJI, PASSPORT_PER_SET, PRINT_RATES, formatPrice } from "@bit/shared";
import { Card, EmptyState, ErrorState, Skeleton } from "@bit/ui";
import { PackageSearch } from "lucide-react";
import { useDepartments } from "../hooks/useDepartments";
import { useProducts } from "../hooks/useProducts";

const PRINT_PRICES: [string, number][] = [
  ["B&W print, per page", PRINT_RATES.bw], ["Colour print, per page", PRINT_RATES.color],
  ["B&W, both sides, per sheet", PRINT_RATES.doubleSheet.bw], ["Colour, both sides, per sheet", PRINT_RATES.doubleSheet.color],
  ["Tape binding", PRINT_RATES.binding.tape], ["Spiral binding", PRINT_RATES.binding.spiral],
  ["Lamination, per A4 sheet", PRINT_RATES.lamination], [`Passport photos, set of ${PASSPORT_PER_SET}`, PRINT_RATES.passportSet],
];

function Row({ name, unit, price, mrp }: { name: string; unit?: string; price: number; mrp?: number }) {
  return (
    <li className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <span className="min-w-0">{name}{unit && <span className="ml-2 text-xs text-muted">{unit}</span>}</span>
      <span className="shrink-0 font-semibold tabular-nums">{mrp && mrp > price && <s className="mr-2 text-xs font-normal text-muted">{formatPrice(mrp)}</s>}{formatPrice(price)}</span>
    </li>
  );
}

/** Everything we sell, readable without logging in. */
export default function PriceList() {
  const depts = useDepartments();
  const products = useProducts();
  const error = depts.error ?? products.error;
  return (
    <>
      <h1 className="text-2xl font-extrabold">Products & prices</h1>
      <p className="mt-1 text-sm text-muted">Delivered to your room at BIT Mesra. All prices are in Indian rupees (₹); a small delivery fee is added at checkout.</p>
      <div className="mt-5 flex flex-col gap-4">
        {error ? <ErrorState title="Couldn't load the prices" error={error} onRetry={() => { void depts.refetch(); void products.refetch(); }} />
          : !depts.data || !products.data ? <Skeleton className="h-64 w-full rounded-card" />
          : !products.data.length ? <EmptyState icon={PackageSearch} title="Products are coming soon" />
          : depts.data.map(d => {
            const isPrint = d.slug === "print";
            const list = products.data.filter(p => p.departmentId === d.id);
            if (!isPrint && !list.length) return null;
            return (
              <Card key={d.id} className="p-0 text-sm">
                <h2 className="px-4 pt-4 pb-2 text-base font-bold">{DEPT_EMOJI[d.slug]} {d.name}</h2>
                <ul className="divide-y divide-line/70">
                  {isPrint ? PRINT_PRICES.map(([name, price]) => <Row key={name} name={name} price={price} />)
                    : list.map(p => <Row key={p.id} name={p.name} unit={p.unit} price={p.price} mrp={p.mrp} />)}
                </ul>
              </Card>
            );
          })}
      </div>
    </>
  );
}
