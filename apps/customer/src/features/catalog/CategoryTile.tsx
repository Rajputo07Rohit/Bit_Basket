import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import { DEPT_EMOJI, DEPT_TAGLINE, opensLabel, type Department, type DeptSlug } from "@bit/shared";
import { cn } from "@bit/ui";

const tone: Record<DeptSlug, string> = {
  print: "bg-print/10 border-print/15 hover:border-print/40",
  stationery: "bg-stationery/10 border-stationery/15 hover:border-stationery/40",
  hostel: "bg-hostel/10 border-hostel/15 hover:border-hostel/40",
  food: "bg-food/10 border-food/15 hover:border-food/40",
};

export function CategoryTile({ dept }: { dept: Department }) {
  const to = dept.slug === "print" ? "/print" : `/c/${dept.slug}`;
  return (
    <Link to={to}
      className={cn("group relative flex min-h-32 flex-col justify-between gap-3 overflow-hidden rounded-card border p-3 transition-all hover:-translate-y-0.5 hover:shadow-md md:min-h-40 md:p-4", tone[dept.slug])}>
      <div className="flex items-start justify-between gap-2">
        <span className={cn("text-4xl transition-transform group-hover:scale-110 md:text-5xl", !dept.isOpen && "grayscale")}>{DEPT_EMOJI[dept.slug]}</span>
        {dept.isOpen
          ? <span className="inline-flex items-center gap-1 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-semibold text-ink shadow-sm"><Clock className="size-3 text-brand" />{dept.etaMinutes} min</span>
          : <span className="rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-semibold text-danger shadow-sm">{opensLabel(dept)}</span>}
      </div>
      <div>
        <p className="font-display text-[15px] leading-tight font-bold md:text-base">{dept.name}</p>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{dept.isOpen ? DEPT_TAGLINE[dept.slug] : "Closed now · browse menu"}</p>
      </div>
    </Link>
  );
}
