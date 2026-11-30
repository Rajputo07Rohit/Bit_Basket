import type { HTMLAttributes } from "react";
import type { DeptSlug } from "@bit/shared/types";
import { cn } from "../cn";

export type BadgeTone = DeptSlug | "brand" | "accent" | "danger" | "muted" | "info" | "warning" | "solid";

const tones: Record<BadgeTone, string> = {
  print: "bg-print/10 text-print",
  stationery: "bg-stationery/10 text-stationery",
  hostel: "bg-hostel/10 text-hostel",
  food: "bg-food/10 text-food",
  brand: "bg-brand/10 text-brand-dark",
  accent: "bg-accent text-on-accent",
  danger: "bg-danger/10 text-danger",
  muted: "bg-line text-muted",
  info: "bg-info/10 text-info",
  warning: "bg-warning/10 text-warning",
  solid: "bg-brand text-white",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> { tone?: BadgeTone }

export const Badge = ({ tone = "muted", className, ...rest }: BadgeProps) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)} {...rest} />
);
