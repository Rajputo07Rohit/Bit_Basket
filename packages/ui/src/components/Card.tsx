import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../cn";

export const Card = ({ className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("rounded-card bg-card border border-line/70 p-4 shadow-card", className)} {...rest} />
);

export const CardHeader = ({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) => (
  <div className={cn("flex items-center justify-between gap-2 pb-3", className)}>
    <h3 className="text-base font-bold">{title}</h3>
    {action}
  </div>
);

export const CardFooter = ({ className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("mt-3 border-t border-line pt-3", className)} {...rest} />
);
