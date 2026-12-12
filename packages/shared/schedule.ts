/**
 * Scheduled delivery slots. Slots are 30 minutes, 9 am to 11 pm India time, for today and the
 * next two days. Times are worked out in IST whatever the browser's time zone is, and the
 * server checks a chosen slot with the same rules (isValidSlot).
 */
const IST_OFFSET = 330 * 60_000;
const SLOT_MS = 30 * 60_000;
/** First slot starts 09:00, last one ends 23:00 (minutes after midnight, IST). */
export const SLOT_DAY_START = 9 * 60;
export const SLOT_DAY_END = 23 * 60;
/** A slot must start at least this far ahead, so the shop has time to get it ready. */
export const SLOT_LEAD_MS = 30 * 60_000;
export const SLOT_DAYS = 3;

export interface DeliverySlot {
  /** ISO time the slot starts; this is what the order stores as scheduledFor. */
  start: string;
  /** "YYYY-MM-DD" in IST, for grouping by day. */
  day: string;
  /** "10:00–10:30 am" (12 h, IST). */
  label: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Minutes after midnight → "10:30" and "am"/"pm" (12-hour clock). */
const clock12 = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  return { time: `${h % 12 || 12}:${pad(min % 60)}`, period: h < 12 ? "am" : "pm" };
};
/** "10:00–10:30 am", or "11:30 am–12:00 pm" when the slot crosses noon. */
const range12 = (min: number) => {
  const a = clock12(min), b = clock12(min + 30);
  return a.period === b.period ? `${a.time}–${b.time} ${b.period}` : `${a.time} ${a.period}–${b.time} ${b.period}`;
};
/** Minutes after midnight IST for a timestamp. */
const istMinutes = (t: number) => Math.floor(((t + IST_OFFSET) % 86_400_000) / 60_000);

/** "10:00–10:30 am" for a slot starting at `iso`. */
export const slotRange = (iso: string) => range12(istMinutes(new Date(iso).getTime()));

/** "YYYY-MM-DD" in IST. */
export const istDay = (t: number | string | Date) => new Date(new Date(t).getTime() + IST_OFFSET).toISOString().slice(0, 10);

/** Every slot a student can pick right now, earliest first. */
export function deliverySlots(now = Date.now()): DeliverySlot[] {
  const ist = new Date(now + IST_OFFSET);
  const out: DeliverySlot[] = [];
  for (let d = 0; d < SLOT_DAYS; d++) {
    for (let m = SLOT_DAY_START; m < SLOT_DAY_END; m += 30) {
      // Date.UTC rolls days and months over by itself.
      const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + d, 0, m) - IST_OFFSET;
      if (start < now + SLOT_LEAD_MS) continue;
      out.push({ start: new Date(start).toISOString(), day: istDay(start), label: range12(m) });
    }
  }
  return out;
}

/**
 * Server-side check. A few minutes of grace on the lead time, so a slot picked just before it
 * dropped off the list still goes through.
 */
export function isValidSlot(iso: string, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || t % SLOT_MS !== 0) return false; // IST is UTC+5:30, so slots sit on UTC half hours too
  const m = istMinutes(t);
  return m >= SLOT_DAY_START && m < SLOT_DAY_END
    && t >= now + SLOT_LEAD_MS - 10 * 60_000
    && t <= now + SLOT_DAYS * 86_400_000;
}

/** "Today", "Tomorrow" or "Mon, 14 Dec" for a "YYYY-MM-DD" day. */
export function dayLabel(day: string, now = Date.now()) {
  const today = istDay(now);
  if (day === today) return "Today";
  if (day === istDay(now + 86_400_000)) return "Tomorrow";
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/** "Today, 10:00–10:30 am" for an order's scheduledFor. */
export const scheduleLabel = (iso: string, now = Date.now()) => `${dayLabel(istDay(iso), now)}, ${slotRange(iso)}`;
