import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { Department, DeptSlug } from "@bit/shared";
import { Badge, Card, ErrorState, SkeletonRow, cn } from "@bit/ui";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-xl font-bold sm:text-2xl">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Loading skeleton / error with retry / content, for a single query. */
export function QueryView<T>({ query, title = "Couldn't load this", rows = 5, children }: {
  query: UseQueryResult<T>; title?: string; rows?: number; children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <Card>{Array.from({ length: rows }, (_, i) => <SkeletonRow key={i} />)}</Card>;
  if (query.isError) return <Card><ErrorState title={title} error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} /></Card>;
  return <>{children(query.data)}</>;
}

export const Table = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("overflow-x-auto rounded-card border border-line/70 bg-card shadow-card", className)}>
    <table className="w-full min-w-max text-left text-sm">{children}</table>
  </div>
);
export const Th = ({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn("border-b border-line bg-surface/60 px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted", className)} {...rest} />
);
export const Td = ({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn("border-b border-line/60 px-3 py-2.5 align-middle", className)} {...rest} />
);

export function StatCard({ label, value, change, invert, hint }: { label: string; value: ReactNode; change?: number; invert?: boolean; hint?: string }) {
  const good = change == null || change === 0 ? null : invert ? change < 0 : change > 0;
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      {change != null && (
        <p className={cn("flex items-center gap-0.5 text-xs font-medium", good == null ? "text-muted" : good ? "text-brand" : "text-danger")}>
          {change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
          {Math.abs(change)}% {hint ?? "vs previous day"}
        </p>
      )}
    </Card>
  );
}

export const DeptBadge = ({ dept }: { dept?: Department }) =>
  dept ? <Badge tone={dept.slug as DeptSlug}>{dept.name}</Badge> : <Badge>Unknown</Badge>;

/** Pill-style filter buttons. */
export function Segmented<T extends string>({ value, onChange, options, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string;
}) {
  return (
    <div role="tablist" className={cn("inline-flex flex-wrap gap-1 rounded-xl border border-line bg-card p-1", className)}>
      {options.map(o => (
        <button key={o.value} role="tab" type="button" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold transition",
            o.value === value ? "bg-brand text-white" : "text-muted hover:bg-surface hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small search box used above tables. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
      className="h-9 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 sm:w-64" />
  );
}

export const SelectSm = ({ className, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn("h-9 rounded-xl border border-line bg-card px-2.5 text-sm outline-none focus:border-brand", className)} {...rest} />
);
