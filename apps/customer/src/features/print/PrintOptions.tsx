import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { MAX_PRINT_COPIES, PRINT_RATES, formatPrice, type PrintOptions as Opts } from "@bit/shared";
import { cn } from "@bit/ui";

function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; label: string; options: { value: T; title: ReactNode; sub?: ReactNode }[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(o => {
          const active = o.value === value;
          return (
            <button key={o.value} type="button" aria-pressed={active} onClick={() => onChange(o.value)}
              className={cn("rounded-xl border-2 px-2 py-2.5 text-center transition-colors",
                active ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-card hover:border-brand/40")}>
              <span className="block text-sm font-bold">{o.title}</span>
              {o.sub && <span className={cn("block text-[11px]", active ? "text-brand-dark/80" : "text-muted")}>{o.sub}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function PrintOptions({ value, onChange }: { value: Opts; onChange: (v: Opts) => void }) {
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="flex flex-col gap-5">
      <Segmented label="Colour" value={value.color} onChange={v => set("color", v)} options={[
        { value: "bw", title: "⚫ B&W", sub: `${formatPrice(PRINT_RATES.bw)}/page` },
        { value: "color", title: "🌈 Colour", sub: `${formatPrice(PRINT_RATES.color)}/page` },
      ]} />
      <Segmented label="Sides" value={value.sides} onChange={v => set("sides", v)} options={[
        { value: "single", title: "Single-sided" },
        { value: "double", title: "Double-sided", sub: `Save ${Math.round((1 - PRINT_RATES.doubleSideFactor) * 100)}%` },
      ]} />
      <Segmented label="Binding" value={value.binding} onChange={v => set("binding", v)} options={[
        { value: "none", title: "None", sub: "Loose" },
        { value: "staple", title: "Staple", sub: `+${formatPrice(PRINT_RATES.binding.staple)}` },
        { value: "spiral", title: "Spiral", sub: `+${formatPrice(PRINT_RATES.binding.spiral)}` },
      ]} />
      <div className="flex items-center justify-between">
        <div><p className="text-sm font-bold">Copies</p><p className="text-xs text-muted">Up to {MAX_PRINT_COPIES}</p></div>
        <div className="inline-flex h-11 items-center rounded-xl border-2 border-line bg-card">
          <button type="button" aria-label="Fewer copies" disabled={value.copies <= 1} onClick={() => set("copies", value.copies - 1)}
            className="grid h-full w-11 place-items-center text-brand disabled:text-muted"><Minus className="size-4" strokeWidth={3} /></button>
          <span className="w-8 text-center font-display text-lg font-bold tabular-nums" aria-live="polite">{value.copies}</span>
          <button type="button" aria-label="More copies" disabled={value.copies >= MAX_PRINT_COPIES} onClick={() => set("copies", value.copies + 1)}
            className="grid h-full w-11 place-items-center text-brand disabled:text-muted"><Plus className="size-4" strokeWidth={3} /></button>
        </div>
      </div>
    </div>
  );
}
