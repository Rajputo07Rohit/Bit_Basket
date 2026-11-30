import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ScrollText } from "lucide-react";
import { api, formatDateTime } from "@bit/shared";
import { Badge, Card, EmptyState, cn } from "@bit/ui";
import { PageHeader, QueryView, SearchBox, SelectSm, Table, Td, Th } from "../components/common";

const AREA_LABEL: Record<string, string> = {
  order: "Orders", product: "Products", stock: "Stock", department: "Departments", payment: "Payments",
  delivery: "Delivery", print: "Print", student: "Students", staff: "Staff", settings: "Settings",
};

/** Shows only the fields that changed. */
function Diff({ before, after }: { before?: unknown; after?: unknown }) {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter(k => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  if (!keys.length) return <p className="text-xs text-muted">No field changes recorded.</p>;
  const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
      {keys.map(k => (
        <Fragment key={k}>
          <dt className="font-medium">{k}</dt>
          <dd className="break-all"><span className="text-danger line-through">{show(b[k])}</span> → <span className="text-brand">{show(a[k])}</span></dd>
        </Fragment>
      ))}
    </dl>
  );
}

export default function AuditLog() {
  const q = useQuery({ queryKey: ["audit"], queryFn: () => api.getAuditLog() });
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => {
    const n = search.trim().toLowerCase();
    return (q.data ?? []).filter(e => (!area || e.action.startsWith(`${area}.`)) && (!n || [e.who, e.entity, e.action].some(f => f.toLowerCase().includes(n))));
  }, [q.data, search, area]);

  return (
    <>
      <PageHeader title="Audit log" description="Every change staff make, newest first. Click a row to see what changed." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search person or item" />
        <SelectSm value={area} onChange={e => setArea(e.target.value)} aria-label="Area">
          <option value="">All areas</option>
          {Object.entries(AREA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectSm>
      </div>
      <QueryView query={q} title="Couldn't load the audit log">
        {() => !rows.length ? <Card><EmptyState icon={ScrollText} title="Nothing logged yet" /></Card> : (
          <Table>
            <thead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Item</Th><Th /></tr></thead>
            <tbody>
              {rows.map(e => (
                <Fragment key={e.id}>
                  <tr className="cursor-pointer hover:bg-surface/60" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                    <Td className="text-muted">{formatDateTime(e.at)}</Td>
                    <Td className="font-medium">{e.who}</Td>
                    <Td><Badge tone="info">{e.action}</Badge></Td>
                    <Td>{e.entity}</Td>
                    <Td className="text-right"><ChevronDown className={cn("inline size-4 text-muted transition", open === e.id && "rotate-180")} /></Td>
                  </tr>
                  {open === e.id && <tr><td colSpan={5} className="border-b border-line bg-surface/40 px-3 py-3"><Diff before={e.before} after={e.after} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </Table>
        )}
      </QueryView>
    </>
  );
}
