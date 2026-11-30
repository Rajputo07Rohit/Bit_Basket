import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@bit/ui";

/** Title row with a back button for inner pages. Falls back to `fallback` when there's no history. */
export function PageHeader({ title, sub, right, fallback = "/", className, back = true }: {
  title: ReactNode; sub?: ReactNode; right?: ReactNode; fallback?: string; className?: string; back?: boolean;
}) {
  const navigate = useNavigate();
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback));
  return (
    <div className={cn("mb-4 flex items-center gap-3 md:mb-6", className)}>
      {back && (
        <button type="button" onClick={goBack} aria-label="Go back"
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-card shadow-card transition-colors hover:bg-surface">
          <ArrowLeft className="size-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-extrabold md:text-2xl">{title}</h1>
        {sub && <p className="truncate text-xs text-muted md:text-sm">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
