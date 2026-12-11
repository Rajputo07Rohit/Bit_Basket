import type { ReactNode } from "react";
import { cn } from "@bit/ui";

/** Sticky bottom action bar on phones, sitting right on top of the tab bar (whatever the device's safe area). */
export function MobileActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("fixed inset-x-0 bottom-(--tabbar-h) z-20 border-t border-line/70 bg-card/95 px-4 py-3 backdrop-blur-lg md:hidden", className)}>
      <div className="mx-auto flex max-w-xl items-center gap-3">{children}</div>
    </div>
  );
}
