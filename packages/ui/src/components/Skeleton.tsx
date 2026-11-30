import { cn } from "../cn";

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("animate-pulse rounded-md bg-line/70", className)} />
);

export const SkeletonCard = () => (
  <div className="rounded-card border border-line bg-card p-3">
    <Skeleton className="aspect-square w-full rounded-lg" />
    <Skeleton className="mt-3 h-3.5 w-4/5" />
    <Skeleton className="mt-2 h-3 w-1/3" />
    <div className="mt-3 flex items-center justify-between">
      <Skeleton className="h-4 w-12" /><Skeleton className="h-8 w-18 rounded-lg" />
    </div>
  </div>
);

export const SkeletonRow = () => (
  <div className="flex items-center gap-3 py-3">
    <Skeleton className="size-10 rounded-lg" />
    <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
    <Skeleton className="h-4 w-14" />
  </div>
);

export const SkeletonText = ({ lines = 3 }: { lines?: number }) => (
  <div className="space-y-2">
    {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")} />)}
  </div>
);
