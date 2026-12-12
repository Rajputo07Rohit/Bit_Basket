import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Zap } from "lucide-react";
import { dayLabel, deliverySlots, groupBy } from "@bit/shared";
import { cn } from "@bit/ui";

/**
 * "As soon as possible" or a 30-minute slot today or in the next two days.
 * `value` is the slot's start (ISO), or undefined for as soon as possible.
 */
export function DeliveryTime({ value, onChange, etaMinutes }: {
  value?: string; onChange: (v: string | undefined) => void; etaMinutes: number;
}) {
  // Refresh the list every minute so slots that are too close drop off.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const slots = useMemo(() => deliverySlots(now), [now]);
  const days = useMemo(() => Object.entries(groupBy(slots, s => s.day)), [slots]);
  const [day, setDay] = useState(() => days[0]?.[0] ?? "");
  const scheduled = value !== undefined;

  // The picked slot is gone (time moved on): fall back to the first one still open.
  useEffect(() => {
    if (value && !slots.some(s => s.start === value)) onChange(slots[0]?.start);
  }, [slots, value, onChange]);
  useEffect(() => { if (!days.some(([d]) => d === day)) setDay(days[0]?.[0] ?? ""); }, [days, day]);

  const option = (active: boolean) => cn("flex flex-1 items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors",
    active ? "border-brand bg-brand-soft/60" : "border-line bg-card hover:border-brand/40");

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Delivery time" className="flex flex-col gap-2 sm:flex-row">
        <button type="button" role="radio" aria-checked={!scheduled} onClick={() => onChange(undefined)} className={option(!scheduled)}>
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", !scheduled ? "bg-brand text-white" : "bg-surface text-muted")}><Zap className="size-5" /></span>
          <span><span className="block text-sm font-bold">Now</span><span className="block text-xs text-muted">In about {etaMinutes} min</span></span>
        </button>
        <button type="button" role="radio" aria-checked={scheduled} disabled={!slots.length}
          onClick={() => onChange(days.find(([d]) => d === day)?.[1]?.[0]?.start ?? slots[0]?.start)}
          className={cn(option(scheduled), !slots.length && "cursor-not-allowed opacity-50")}>
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", scheduled ? "bg-brand text-white" : "bg-surface text-muted")}><CalendarClock className="size-5" /></span>
          <span><span className="block text-sm font-bold">Schedule</span><span className="block text-xs text-muted">Pick a time slot</span></span>
        </button>
      </div>

      {scheduled && (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-3">
          <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Day">
            {days.map(([d]) => (
              <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => setDay(d)}
                className={cn("h-9 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors",
                  d === day ? "border-brand bg-brand text-white" : "border-line bg-card text-ink hover:border-brand/50")}>
                {dayLabel(d, now)}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Time slot" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(days.find(([d]) => d === day)?.[1] ?? []).map(s => (
              <button key={s.start} type="button" role="radio" aria-checked={s.start === value} onClick={() => onChange(s.start)}
                className={cn("h-10 rounded-lg border text-sm tabular-nums transition-colors",
                  s.start === value ? "border-brand bg-brand-soft font-bold text-brand-dark" : "border-line bg-card hover:border-brand/40")}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">We deliver within the slot you pick (9 am – 11 pm).</p>
        </div>
      )}
    </div>
  );
}
