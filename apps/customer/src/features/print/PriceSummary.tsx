import { BINDING_LABEL, PRINT_RATES, computePrintPrice, formatPrice, type PrintOptions } from "@bit/shared";

export function PriceSummary({ pages, options }: { pages: number; options: PrintOptions }) {
  const p = computePrintPrice(pages, options);
  const rows: [string, string][] = [
    [`Printing · ${pages || 0} pg${options.sides === "double" ? " 2-sided" : ""}${options.copies > 1 ? ` × ${options.copies} copies` : ""}`, formatPrice(p.printing)],
    ...(p.binding ? [[`${BINDING_LABEL[options.binding]} × ${options.copies}`, formatPrice(p.binding)] as [string, string]] : []),
    ...(p.lamination ? [[`Lamination · ${p.sheets} sheet${p.sheets > 1 ? "s" : ""} × ${formatPrice(PRINT_RATES.lamination)}`, formatPrice(p.lamination)] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col gap-2 text-sm">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="text-muted">{k}</span><span className="font-medium tabular-nums">{v}</span></div>)}
      <div className="mt-1 flex justify-between border-t border-dashed border-line pt-2 font-display text-base font-extrabold">
        <span>Print total</span><span className="tabular-nums">{formatPrice(p.total)}</span>
      </div>
    </div>
  );
}
