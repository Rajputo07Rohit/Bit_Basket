import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flame, Moon, Store } from "lucide-react";
import { api, type StoreMode } from "@bit/shared";
import { ConfirmDialog, cn } from "@bit/ui";
import { useStaffAuth } from "../features/auth/staffStore";
import { useAction } from "../hooks";

const MODES: Record<StoreMode, { label: string; icon: typeof Store; tone: string }> = {
  open: { label: "Store open", icon: Store, tone: "border-brand/40 bg-brand-soft text-brand-dark" },
  rush: { label: "Rush mode", icon: Flame, tone: "border-warning/40 bg-warning/15 text-warning" },
  closed: { label: "Store closed", icon: Moon, tone: "border-danger/40 bg-danger/10 text-danger" },
};

const CONFIRM: Record<StoreMode, { title: string; message: string; label: string }> = {
  open: { title: "Open the store?", message: "Students can place orders again, with normal delivery times.", label: "Open store" },
  rush: { title: "Turn on rush mode?", message: "Students can still order, but every delivery time shown to them goes up by the rush minutes set in Settings, and they see a 'lots of orders' notice.", label: "Turn on rush mode" },
  closed: { title: "Close the store?", message: "Students can still browse, but nobody can place a new order until you open the store again. Orders already placed are not affected.", label: "Close store" },
};

/**
 * Whole-store switch in the top bar: open, rush (longer delivery times) or closed (no new
 * orders). Super admins can change it; other staff see the current state.
 */
export function StoreSwitch({ className }: { className?: string }) {
  const role = useStaffAuth(s => s.staff?.role);
  const q = useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings(), refetchInterval: 60_000, enabled: !!role && role !== "delivery" });
  const [next, setNext] = useState<StoreMode | null>(null);
  const save = useAction((mode: StoreMode) => api.saveSettings({ storeMode: mode }), {
    invalidate: [["settings"]],
    success: (_r, mode) => (mode === "open" ? "Store is open" : mode === "rush" ? "Rush mode is on" : "Store is closed"),
    onSuccess: () => setNext(null),
  });
  const mode = q.data?.storeMode;
  if (!mode || role === "delivery") return null;
  const { label, icon: Icon, tone } = MODES[mode];
  const box = cn("flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold", tone, className);

  if (role !== "super_admin") {
    return <span className={box} title="Only a super admin can change this"><Icon className="size-3.5" /> <span className="max-sm:sr-only">{label}</span></span>;
  }
  return (
    <>
      <label className={cn(box, "relative cursor-pointer")}>
        <Icon className="size-3.5" aria-hidden />
        <span className="sr-only">Store status</span>
        <select value={mode} onChange={e => setNext(e.target.value as StoreMode)}
          className="cursor-pointer appearance-none bg-transparent pr-1 font-semibold outline-none max-sm:absolute max-sm:inset-0 max-sm:opacity-0">
          {(Object.keys(MODES) as StoreMode[]).map(m => <option key={m} value={m}>{MODES[m].label}</option>)}
        </select>
      </label>
      {next && (
        <ConfirmDialog open onOpenChange={o => !o && setNext(null)} danger={next === "closed"}
          title={CONFIRM[next].title} message={CONFIRM[next].message} confirmLabel={CONFIRM[next].label}
          loading={save.isPending} onConfirm={() => save.mutate(next)} />
      )}
    </>
  );
}
