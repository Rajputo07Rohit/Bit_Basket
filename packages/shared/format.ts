/** 4500 → "₹45", 4550 → "₹45.50" */
export const formatPrice = (paise: number) => {
  const r = paise / 100;
  return "₹" + r.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(r) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const toRupees = (paise: number) => paise / 100;

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;

export const minutesSince = (iso: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));

export const timeAgo = (iso: string) => {
  const m = minutesSince(iso);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return formatDate(iso);
};

export const groupBy = <T, K extends string>(items: T[], key: (t: T) => K) =>
  items.reduce((acc, t) => {
    (acc[key(t)] ??= []).push(t);
    return acc;
  }, {} as Partial<Record<K, T[]>>);

/** Is "HH:MM" now between opensAt and closesAt? */
export const isWithinHours = (opensAt: string, closesAt: string, d = new Date()) => {
  const now = d.getHours() * 60 + d.getMinutes();
  const [oh, om] = opensAt.split(":").map(Number);
  const [ch, cm] = closesAt.split(":").map(Number);
  return now >= oh * 60 + om && now < ch * 60 + cm;
};

/** "09:00" → "9 am", "13:30" → "1:30 pm". */
export const time12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

/** What a closed department shows students: its opening time, or "Closed for now" when the whole store is off. */
export const opensLabel = (d: { opensAt: string; storeClosed?: boolean }) =>
  d.storeClosed ? "Closed for now" : `Opens ${time12(d.opensAt)}`;
