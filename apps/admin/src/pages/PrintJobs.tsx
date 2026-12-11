import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Camera, Download, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { api, describePrint, formatPrice, timeAgo, type PrintJob } from "@bit/shared";
import { Badge, Button, Card, EmptyState, StatusBadge } from "@bit/ui";
import { PageHeader, QueryView, Segmented } from "../components/common";
import { useAction } from "../hooks";

const NEXT: Partial<Record<PrintJob["status"], { to: PrintJob["status"]; label: string }>> = {
  queued: { to: "printing", label: "Start printing" },
  printing: { to: "printed", label: "Mark printed" },
};
const TONE = { queued: "warning", printing: "info", printed: "brand" } as const;

/** Fetches the PDF with the staff token and hands it to the browser as a download. */
async function downloadFile(job: PrintJob) {
  try {
    const blob = await api.getPrintFile(job.id);
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: job.fileName }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
    toast.error((e as Error).message);
  }
}

export default function PrintJobs() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [tab, setTab] = useState<"open" | "printed">("open");
  const q = useQuery({ queryKey: ["printJobs"], queryFn: () => api.getPrintJobs(), refetchInterval: 15_000 });
  const m = useAction(({ id, to }: { id: string; to: PrintJob["status"] }) => api.updatePrintJob(id, to), {
    invalidate: [["printJobs"]], success: j => `${j.fileName}: ${j.status}`,
  });

  return (
    <>
      <PageHeader title="Print jobs" description="Files students uploaded to print, including lamination and passport photo jobs. Oldest first."
        actions={<Segmented value={tab} onChange={setTab} options={[{ value: "open", label: "To do" }, { value: "printed", label: "Printed" }]} />} />
      <QueryView query={q} title="Couldn't load print jobs">
        {jobs => {
          const rows = jobs.filter(j => (tab === "printed") === (j.status === "printed"));
          if (tab === "open") rows.reverse();
          if (!rows.length) return <Card><EmptyState icon={Printer} title={tab === "open" ? "Queue is empty" : "Nothing printed yet"} /></Card>;
          return (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map(j => {
                const next = NEXT[j.status];
                const cancelled = j.orderStatus === "cancelled";
                return (
                  <Card key={j.id} className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-2 font-semibold">{j.options.passport ? <Camera className="size-4 shrink-0 text-print" /> : <FileText className="size-4 shrink-0 text-print" />}<span className="truncate">{j.fileName}</span></p>
                      <Badge tone={TONE[j.status]}>{j.status}</Badge>
                    </div>
                    <p className="text-sm text-muted">{describePrint(j.pages, j.options)}</p>
                    {j.instructions && (
                      <p className="rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-sm whitespace-pre-line">
                        <span className="mr-1 font-semibold">Instructions:</span>{j.instructions}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      {j.orderNo && <Link to={`/orders/${j.orderId}`} className="font-semibold text-brand hover:underline">{j.orderNo}</Link>}
                      {j.orderStatus && <StatusBadge status={j.orderStatus} />}
                      <span>{timeAgo(j.createdAt)}</span>
                      <span className="ml-auto text-sm font-semibold text-ink">{formatPrice(j.price)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-2">
                    {j.fileId && j.status !== "printed" && !cancelled && (
                      <Button size="sm" variant="outline" loading={downloading === j.id}
                        onClick={async () => { setDownloading(j.id); await downloadFile(j); setDownloading(null); }}>
                        <Download className="size-3.5" /> {j.options.passport ? "Photo" : "PDF"}
                      </Button>
                    )}
                    {next && !cancelled && (
                      <Button size="sm" loading={m.isPending && m.variables?.id === j.id}
                        onClick={() => m.mutate({ id: j.id, to: next.to })}>{next.label}</Button>
                    )}
                    </div>
                    {cancelled && j.status !== "printed" && <p className="text-xs font-medium text-danger">Order was cancelled — don't print.</p>}
                  </Card>
                );
              })}
            </div>
          );
        }}
      </QueryView>
    </>
  );
}
