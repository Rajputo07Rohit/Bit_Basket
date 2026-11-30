import { cn } from "@bit/ui";

export interface Chip<T extends string> { value: T; label: string; count?: number }

/** Single-select pill row. Scrolls sideways on phones, wraps on wider screens. */
export function FilterChips<T extends string>({ chips, value, onChange, label }: {
  chips: Chip<T>[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {chips.map(c => {
        const active = c.value === value;
        return (
          <button key={c.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(c.value)}
            className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              active ? "border-brand bg-brand text-white" : "border-line bg-card text-ink hover:border-brand/50")}>
            {c.label}
            {c.count != null && <span className={cn("tabular-nums", active ? "opacity-80" : "text-muted")}>{c.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
