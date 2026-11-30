import type { DeptSlug } from "@bit/shared";

/** Department colours and chart styling shared by the Dashboard and Reports. */
export const DEPT_SERIES: { key: DeptSlug; label: string; color: string }[] = [
  { key: "print", label: "Print", color: "var(--color-print)" },
  { key: "stationery", label: "Stationery", color: "var(--color-stationery)" },
  { key: "hostel", label: "Hostel", color: "var(--color-hostel)" },
  { key: "food", label: "Food", color: "var(--color-food)" },
];

export const rupeesAxis = (v: number) => (v >= 100_000 ? `₹${Math.round(v / 100_000)}k` : `₹${Math.round(v / 100)}`);
export const chartTooltip = {
  contentStyle: { background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 12, fontSize: 12 },
  labelStyle: { color: "var(--color-ink)", fontWeight: 600 },
  cursor: { fill: "var(--color-line)", opacity: 0.4 },
};
