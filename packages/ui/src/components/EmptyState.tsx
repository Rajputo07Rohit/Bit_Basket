import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";

export interface EmptyStateProps {
  icon?: LucideIcon; title: string; message?: ReactNode; action?: ReactNode;
  tone?: "default" | "danger"; className?: string;
}

export const EmptyState = ({ icon: Icon, title, message, action, tone = "default", className }: EmptyStateProps) => (
  <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
    {Icon && (
      <div className={cn("mb-4 grid size-14 place-items-center rounded-full", tone === "danger" ? "bg-danger/10 text-danger" : "bg-brand/10 text-brand")}>
        <Icon className="size-7" aria-hidden />
      </div>
    )}
    <h3 className="text-base font-semibold">{title}</h3>
    {message && <p className="mt-1 max-w-xs text-sm text-muted">{message}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);
