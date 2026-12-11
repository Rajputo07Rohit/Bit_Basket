import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";

interface BaseProps {
  open?: boolean; onOpenChange?: (open: boolean) => void; trigger?: ReactNode;
  title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; className?: string;
}

/** An element (not a wrapper component) so Radix can attach its ref to D.Overlay. */
const overlay = <D.Overlay className="fixed inset-0 z-50 bg-overlay" />;

const Head = ({ title, description }: Pick<BaseProps, "title" | "description">) => (
  <div className="mb-4 pr-8">
    <D.Title className="text-base font-semibold">{title}</D.Title>
    {description ? <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>
      : <D.Description className="sr-only">{title}</D.Description>}
  </div>
);

const Close = () => (
  <D.Close aria-label="Close" className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg text-muted hover:bg-surface">
    <X className="size-4" />
  </D.Close>
);

export function Dialog({ open, onOpenChange, trigger, title, description, children, footer, className }: BaseProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        {overlay}
        <D.Content className={cn("fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-card bg-card p-5 shadow-xl focus:outline-none", className)}>
          <Head title={title} description={description} />
          {children}
          {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
          <Close />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Slides in from the right (or up from the bottom on `side="bottom"`). */
export function Sheet({ side = "right", open, onOpenChange, trigger, title, description, children, footer, className }: BaseProps & { side?: "right" | "bottom" | "left" }) {
  const pos = {
    right: "inset-y-0 right-0 h-full w-full max-w-md border-l",
    left: "inset-y-0 left-0 h-full w-72 border-r",
    bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-card border-t",
  }[side];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        {overlay}
        <D.Content className={cn("fixed z-50 flex flex-col border-line bg-card shadow-xl focus:outline-none", pos, className)}>
          <div className="flex-1 overflow-y-auto p-5">
            <Head title={title} description={description} />
            {children}
          </div>
          {footer && <div className="flex justify-end gap-2 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{footer}</div>}
          <Close />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
