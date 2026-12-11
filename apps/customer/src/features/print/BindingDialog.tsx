import { ArrowRight, Check } from "lucide-react";
import { BINDING_LABEL, PRINT_RATES, computePrintPrice, formatPrice, type PrintBinding, type PrintOptions } from "@bit/shared";
import { Button, Dialog, cn } from "@bit/ui";

type Choice = { key: string; title: string; sub: string; price: number; values: PrintBinding[] };

const CHOICES: Choice[] = [
  { key: "none", title: "Loose", sub: "Sheets as they are", price: PRINT_RATES.binding.none, values: ["none"] },
  { key: "staple", title: "Staple", sub: "Stapled at the corner", price: PRINT_RATES.binding.staple, values: ["staple"] },
  { key: "tape", title: "Tape binding", sub: "Taped along the spine", price: PRINT_RATES.binding.tape, values: ["tape"] },
  { key: "spiral", title: "Spiral binding", sub: "Opens flat, good for reports", price: PRINT_RATES.binding.spiral, values: ["spiral"] },
];

/** Popup shown after upload, colour and copies: how should the pages be finished? */
export function BindingDialog({ open, onOpenChange, pages, options, extra = 0, onChange, onConfirm, loading }: {
  open: boolean; onOpenChange: (o: boolean) => void; pages: number; options: PrintOptions;
  /** Price of anything else added with this job (passport photos). */
  extra?: number;
  onChange: (b: PrintBinding) => void; onConfirm: () => void; loading?: boolean;
}) {
  const total = computePrintPrice(pages, options).total + extra;
  const copies = options.copies > 1 ? ` × ${options.copies} copies` : "";
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Your ${pages} page${pages === 1 ? "" : "s"}${copies}: how do you want them?`}
      description="Pick how we should finish your printout."
      footer={
        <div className="flex w-full items-center gap-3">
          <div className="shrink-0"><p className="text-[11px] text-muted">Total</p><p className="font-display text-lg font-extrabold tabular-nums">{formatPrice(total)}</p></div>
          <Button className="flex-1" loading={loading} onClick={onConfirm}>Add to cart <ArrowRight className="size-4" /></Button>
        </div>
      }>
      <div role="radiogroup" aria-label="Binding" className="flex flex-col gap-2">
        {CHOICES.map(c => {
          const active = c.values.includes(options.binding);
          return (
            <div key={c.key} className={cn("rounded-xl border-2 transition-colors", active ? "border-brand bg-brand-soft" : "border-line bg-card hover:border-brand/40")}>
              <button type="button" role="radio" aria-checked={active} onClick={() => !active && onChange(c.values[0])}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", active ? "border-brand bg-brand text-white" : "border-line")}>
                  {active && <Check className="size-3" strokeWidth={4} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{c.title}</span>
                  <span className="block text-xs text-muted">{c.sub}</span>
                </span>
                <span className={cn("shrink-0 text-sm font-bold tabular-nums", c.price ? "" : "text-brand")}>
                  {c.price ? formatPrice(c.price) : "No cost"}
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {options.copies > 1 && options.binding !== "none" && options.binding !== "staple" && (
        <p className="mt-3 text-xs text-muted">{BINDING_LABEL[options.binding]} is charged per copy.</p>
      )}
    </Dialog>
  );
}
