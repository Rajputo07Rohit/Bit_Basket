import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Boxes, History, Minus, Plus } from "lucide-react";
import { api, formatDateTime, isService, type Product, type StockMovement } from "@bit/shared";
import { Badge, Button, Card, Dialog, EmptyState, Input, Select, Sheet, SkeletonText } from "@bit/ui";
import { DeptBadge, PageHeader, QueryView, SearchBox, Segmented, Table, Td, Th } from "../components/common";
import { useAction, useDeptMap, useMyDeptFilter } from "../hooks";

type Reason = Exclude<StockMovement["reason"], "order">;
const REASON_LABEL: Record<StockMovement["reason"], string> = {
  restock: "Restock", damaged: "Damaged / lost", correction: "Correction", order: "Order",
};

export default function Inventory() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [history, setHistory] = useState<Product | null>(null);
  const depts = useDeptMap();
  const mine = useMyDeptFilter();
  const query = useQuery({ queryKey: ["products", "inventory"], queryFn: () => api.getProducts({ goodsOnly: true }) });

  return (
    <>
      <PageHeader title="Inventory" description="Stock for physical products. Every change is logged with who made it." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search products" />
        <Segmented value={filter} onChange={setFilter} options={[
          { value: "all", label: "All" }, { value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" },
        ]} />
      </div>
      <QueryView query={query} title="Couldn't load stock">
        {data => {
          const n = q.trim().toLowerCase();
          const rows = data
            .filter(p => !isService(p) && mine(p.departmentId))
            .filter(p => !n || p.name.toLowerCase().includes(n))
            .filter(p => filter === "all" || (filter === "out" ? p.stock === 0 : p.stock <= p.lowStockAt))
            .sort((a, b) => a.stock - a.lowStockAt - (b.stock - b.lowStockAt));
          if (!rows.length) return <Card><EmptyState icon={Boxes} title="Nothing to show" message={filter !== "all" ? "No products are running low." : undefined} /></Card>;
          return (
            <Table>
              <thead><tr><Th>Product</Th><Th>Department</Th><Th className="text-right">In stock</Th><Th className="text-right">Warn at</Th><Th /></tr></thead>
              <tbody>
                {rows.map(p => (
                  <tr key={p.id} className="hover:bg-surface/60">
                    <Td><span className="font-medium">{p.name}</span> <span className="text-xs text-muted">{p.unit}</span></Td>
                    <Td><DeptBadge dept={depts.get(p.departmentId)} /></Td>
                    <Td className="text-right">
                      {p.stock === 0 ? <Badge tone="danger">Out</Badge>
                        : <span className={p.stock <= p.lowStockAt ? "font-semibold text-warning" : "font-semibold"}>{p.stock}</span>}
                    </Td>
                    <Td className="text-right text-muted">{p.lowStockAt}</Td>
                    <Td className="text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setHistory(p)} aria-label={`History for ${p.name}`}><History className="size-4" /></Button>
                      <Button size="sm" variant="outline" onClick={() => setAdjusting(p)}>Adjust</Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          );
        }}
      </QueryView>
      {adjusting && <AdjustDialog product={adjusting} onClose={() => setAdjusting(null)} />}
      <HistorySheet product={history} onClose={() => setHistory(null)} />
    </>
  );
}

function AdjustDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const [dir, setDir] = useState<1 | -1>(1);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<Reason>("restock");
  const n = Number(qty);
  const valid = Number.isInteger(n) && n > 0;
  const m = useAction(() => api.adjustStock(product.id, dir * n, reason), {
    invalidate: [["products"], ["stock"], ["dashboard"]], success: p => `${p.name}: ${p.stock} in stock`, onSuccess: onClose,
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()} title={`Adjust ${product.name}`} description={`Currently ${product.stock} in stock.`}
      footer={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} loading={m.isPending} onClick={() => m.mutate(undefined)}>
          {valid ? `${dir > 0 ? "Add" : "Remove"} ${n} → ${Math.max(0, product.stock + dir * n)}` : "Save"}
        </Button>
      </>}>
      <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (valid) m.mutate(undefined); }}>
        <Segmented value={dir === 1 ? "add" : "remove"} onChange={v => { setDir(v === "add" ? 1 : -1); setReason(v === "add" ? "restock" : "damaged"); }}
          options={[{ value: "add", label: <span className="flex items-center gap-1"><Plus className="size-3" /> Add</span> }, { value: "remove", label: <span className="flex items-center gap-1"><Minus className="size-3" /> Remove</span> }]} />
        <Input label="Quantity" type="number" min={1} step={1} inputMode="numeric" autoFocus value={qty} onChange={e => setQty(e.target.value)} />
        <Select label="Reason" value={reason} onChange={e => setReason(e.target.value as Reason)}>
          <option value="restock">Restock</option><option value="damaged">Damaged / lost</option><option value="correction">Count correction</option>
        </Select>
      </form>
    </Dialog>
  );
}

function HistorySheet({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ["stock", product?.id], queryFn: () => api.getStockHistory(product!.id), enabled: !!product });
  return (
    <Sheet open={!!product} onOpenChange={o => !o && onClose()} title={product ? `Stock history: ${product.name}` : ""}>
      {q.isPending ? <SkeletonText lines={6} /> : q.isError ? <p className="text-sm text-danger">{q.error.message}</p>
        : !q.data.length ? <p className="text-sm text-muted">No changes recorded yet.</p> : (
          <ul className="divide-y divide-line">
            {q.data.map(m => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span>
                  <span className="block font-medium">{REASON_LABEL[m.reason]}</span>
                  <span className="text-xs text-muted">{formatDateTime(m.at)} · {m.by}</span>
                </span>
                <span className={m.change > 0 ? "font-semibold text-brand" : "font-semibold text-danger"}>{m.change > 0 ? `+${m.change}` : m.change}</span>
              </li>
            ))}
          </ul>
        )}
    </Sheet>
  );
}
