import { Clock } from "lucide-react";
import { time12, type Department } from "@bit/shared";

export const ClosedBanner = ({ dept }: { dept: Department }) => (
  <div className="flex items-center gap-3 rounded-card border border-danger/25 bg-danger/8 p-3 text-sm">
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-danger shadow-card"><Clock className="size-4" /></span>
    <p><span className="font-bold text-danger">{dept.name} is closed right now.</span> <span className="text-muted">{dept.storeClosed ? "We're not taking orders for now." : `Opens at ${time12(dept.opensAt)}.`} You can browse, but ordering is paused.</span></p>
  </div>
);
