import { Check, X } from "lucide-react";
import { ORDER_STATUS, STATUS_FLOW, formatTime, type Order } from "@bit/shared";
import { cn } from "@bit/ui";

const HINT: Record<string, string> = {
  placed: "We've got your order", accepted: "The shop has accepted it", preparing: "Packing your items",
  ready: "Packed and ready to go", out_for_delivery: "On the way to your room", delivered: "Enjoy! 🎉",
};

/** Vertical steps with times. The current step pulses; a cancelled order shows a red end step. */
export function OrderTimeline({ order }: { order: Order }) {
  const at = (s: string) => order.statusHistory.findLast(h => h.status === s)?.at;
  const cancelled = order.status === "cancelled";
  const current = STATUS_FLOW.indexOf(order.status);
  const steps = cancelled
    ? [...STATUS_FLOW.filter(s => at(s)), "cancelled" as const]
    : STATUS_FLOW;

  return (
    <ol className="relative">
      {steps.map((s, i) => {
        const doneStep = cancelled ? true : i <= current;
        const isCurrent = !cancelled && i === current;
        const isCancel = s === "cancelled";
        const time = at(s);
        return (
          <li key={s} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 && <span className={cn("absolute top-7 left-[13px] h-[calc(100%-1.5rem)] w-0.5", doneStep && i < (cancelled ? steps.length - 1 : current) ? "bg-brand" : "bg-line")} />}
            <span className={cn("relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2",
              isCancel ? "border-danger bg-danger text-white"
                : doneStep ? "border-brand bg-brand text-white" : "border-line bg-card",
              isCurrent && order.status !== "delivered" && "animate-pulse-ring")}>
              {isCancel ? <X className="size-3.5" strokeWidth={3} /> : doneStep ? <Check className="size-3.5" strokeWidth={3} /> : null}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className={cn("text-sm font-bold", !doneStep && "text-muted", isCancel && "text-danger")}>{ORDER_STATUS[s].label}</p>
              <p className="text-xs text-muted">{isCancel ? "This order was cancelled" : isCurrent || doneStep ? HINT[s] : ""}</p>
            </div>
            {time && <span className="pt-0.5 text-xs text-muted tabular-nums">{formatTime(time)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
