import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { api, type StorageGroup, type StorageReport } from "@bit/shared";
import { Button, Card, ConfirmDialog, cn } from "@bit/ui";
import { PageHeader, QueryView, Table, Td, Th } from "../components/common";
import { useAction } from "../hooks";

const fmt = (b: number) => b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`;

const GROUPS: { key: StorageGroup; label: string; note: string; removable: boolean }[] = [
  { key: "queued", label: "Waiting to print", note: "Needed. Kept until printed.", removable: false },
  { key: "printed", label: "Printed, not yet delivered", note: "Safe to delete unless a reprint is needed.", removable: true },
  { key: "finished", label: "Delivered or cancelled orders", note: "Not needed any more.", removable: true },
  { key: "unordered", label: "Uploaded but not ordered", note: "Free up space deletes these straight away; otherwise they go by themselves after 2 hours.", removable: true },
];

export default function Storage() {
  const q = useQuery({ queryKey: ["storage"], queryFn: () => api.getStorage(), refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title="Storage" description="Database space used by student print files. The free MongoDB plan has 512 MB in total." />
      <QueryView query={q} title="Couldn't load storage">{r => <StorageView report={r} />}</QueryView>
    </>
  );
}

function StorageView({ report: r }: { report: StorageReport }) {
  const [confirm, setConfirm] = useState(false);
  const clean = useAction(() => api.cleanupStorage(), {
    invalidate: [["storage"], ["printJobs"]],
    success: x => x.deleted ? `Deleted ${x.deleted} file${x.deleted > 1 ? "s" : ""}, freed ${fmt(x.freedBytes)}` : "Nothing to delete",
    onSuccess: () => setConfirm(false),
  });
  const pct = Math.min(100, (r.usedBytes / r.limitBytes) * 100);
  const pausePct = (r.pauseUploadsAtBytes / r.limitBytes) * 100;
  const alertPct = (r.alertAtBytes / r.limitBytes) * 100;
  const paused = r.usedBytes >= r.pauseUploadsAtBytes;
  const warn = r.usedBytes >= r.alertAtBytes;
  const saved = r.printFiles.originalBytes - r.printFiles.storedBytes;

  return (
    <div className="grid max-w-3xl gap-4">
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-2xl font-bold tabular-nums">{fmt(r.usedBytes)} <span className="text-base font-medium text-muted">of {fmt(r.limitBytes)}</span></p>
          <p className={cn("text-sm font-medium", paused ? "text-danger" : warn || pct > 60 ? "text-warning" : "text-muted")}>
            {paused ? "Print uploads are paused" : warn ? `Almost full · ${pct.toFixed(0)}% used` : `${pct.toFixed(0)}% used`}
          </p>
        </div>
        <div className="relative h-3 overflow-hidden rounded-full bg-surface" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Database space used">
          <div className={cn("h-full rounded-full", paused ? "bg-danger" : warn ? "bg-warning" : "bg-brand")} style={{ width: `${pct}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-warning" style={{ left: `${alertPct}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-danger/60" style={{ left: `${pausePct}%` }} />
        </div>
        <p className="text-xs text-muted">
          Admins get a warning at {fmt(r.alertAtBytes)} (the amber line). New print uploads pause at {fmt(r.pauseUploadsAtBytes)} (the red line), so orders and logins keep working.
          This total includes orders, products and everything else, not only files.
        </p>
      </Card>

      <Card className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Print files</h2>
            <p className="text-sm text-muted">
              {r.printFiles.count} file{r.printFiles.count === 1 ? "" : "s"} · {fmt(r.printFiles.storedBytes)}
              {saved > 0 && <> · compression saved {fmt(saved)}</>}
            </p>
          </div>
          <Button variant="danger" disabled={!r.removable.count} onClick={() => setConfirm(true)}>
            <Trash2 className="size-4" /> Free up {r.removable.count ? fmt(r.removable.bytes) : "space"}
          </Button>
        </div>
        <Table>
          <thead><tr><Th>Files</Th><Th className="text-right">Count</Th><Th className="text-right">Size</Th></tr></thead>
          <tbody>
            {GROUPS.map(g => (
              <tr key={g.key}>
                <Td><p className="font-medium">{g.label}</p><p className="text-xs text-muted">{g.note}</p></Td>
                <Td className="text-right tabular-nums">{r.printFiles.groups[g.key].count}</Td>
                <Td className="text-right tabular-nums">{fmt(r.printFiles.groups[g.key].bytes)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {confirm && (
        <ConfirmDialog open onOpenChange={o => !o && setConfirm(false)} danger
          title={`Delete ${r.removable.count} file${r.removable.count === 1 ? "" : "s"}?`}
          message={<>This deletes PDFs from delivered or cancelled orders, jobs already marked printed, and uploads that were never ordered (a student checking out right now may need to upload theirs again). Orders keep their details, but these files can't be downloaded again. Files still waiting to print are kept.</>}
          confirmLabel={`Delete and free ${fmt(r.removable.bytes)}`} loading={clean.isPending} onConfirm={() => clean.mutate()} />
      )}
    </div>
  );
}
