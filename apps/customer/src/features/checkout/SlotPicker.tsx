import { useEffect, useMemo } from "react";
import { SLOTS, isSlotPast } from "@bit/shared";
import { cn } from "@bit/ui";

/** Remaining slots today (past ones hidden); after the last slot, tomorrow's first slots. */
export function useSlots() {
  return useMemo(() => {
    const today = SLOTS.filter(s => !isSlotPast(s)).slice(0, 12);
    return today.length ? today.map(s => ({ value: s, day: "Today" }))
      : SLOTS.slice(0, 8).map(s => ({ value: `Tomorrow ${s}`, day: "Tomorrow" }));
  }, []);
}

const fmt = (s: string) => s.replace(/^Tomorrow /, "").replace(/(\d{2}):(\d{2})/g, (_, h, m) => {
  const hh = Number(h); return `${hh % 12 || 12}:${m}${hh < 12 ? "am" : "pm"}`;
});

export function SlotPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const slots = useSlots();
  useEffect(() => { if (!value && slots[0]) onChange(slots[0].value); }, [value, slots, onChange]);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-muted uppercase">{slots[0]?.day}</p>
      <div role="radiogroup" aria-label="Delivery slot" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {slots.map((s, i) => {
          const active = s.value === value;
          return (
            <button key={s.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(s.value)}
              className={cn("flex shrink-0 flex-col items-start rounded-xl border-2 px-3 py-2 text-left transition-colors",
                active ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-card hover:border-brand/40")}>
              <span className="text-sm font-bold whitespace-nowrap">{fmt(s.value)}</span>
              {i === 0 && <span className="text-[10px] font-semibold text-brand">Earliest</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
