import { BINDING_LABEL, PASSPORT_PER_SET, computePrintPrice, passportOptions, formatPrice, type PrintOptions } from "@bit/shared";

export function PriceSummary({ pages, options, photoSets = 0 }: {
  pages: number; options: PrintOptions;
  /** Sets of passport photos going in the cart with the PDF. */
  photoSets?: number;
}) {
  const p = computePrintPrice(pages, options);
  const photos = photoSets ? computePrintPrice(1, passportOptions(photoSets)).total : 0;
  const rows: [string, string][] = [
    [`Printing · ${pages || 0} pg${options.sides === "double" ? " 2-sided" : ""}${options.copies > 1 ? ` × ${options.copies} copies` : ""}`, formatPrice(p.printing)],
    ...(p.binding ? [[`${BINDING_LABEL[options.binding]} × ${options.copies}`, formatPrice(p.binding)] as [string, string]] : []),
    ...(photos ? [[`Passport photos · ${photoSets * PASSPORT_PER_SET} pcs`, formatPrice(photos)] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col gap-2 text-sm">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="text-muted">{k}</span><span className="font-medium tabular-nums">{v}</span></div>)}
      <div className="mt-1 flex justify-between border-t border-dashed border-line pt-2 font-display text-base font-extrabold">
        <span>Print total</span><span className="tabular-nums">{formatPrice(p.total + photos)}</span>
      </div>
    </div>
  );
}
