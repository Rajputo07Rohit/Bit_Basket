import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { api, isService, productEmoji, type DeptSlug } from "@bit/shared";
import { Badge, Card, EmptyState, Price, buttonClass } from "@bit/ui";
import { DeptBadge, PageHeader, QueryView, SearchBox, SelectSm, Table, Td, Th } from "../components/common";
import { useDepartments, useDeptMap, useMyDeptFilter } from "../hooks";

export default function Products() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [show, setShow] = useState<"active" | "all" | "archived">("active");
  const depts = useDeptMap();
  const allDepts = useDepartments().data ?? [];
  const mine = useMyDeptFilter();
  const query = useQuery({
    queryKey: ["products", "admin", dept, q],
    queryFn: () => api.getProducts({ dept: dept || undefined, q: q || undefined, includeInactive: true }),
  });

  return (
    <>
      <PageHeader title="Products" description="Everything students can order. Archived products stay on old orders."
        actions={<Link to="/products/new" className={buttonClass({ size: "sm" })}><Plus className="size-4" /> New product</Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search name or tag" />
        <SelectSm value={dept} onChange={e => setDept(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {allDepts.filter(d => mine(d.id)).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </SelectSm>
        <SelectSm value={show} onChange={e => setShow(e.target.value as typeof show)} aria-label="Show">
          <option value="active">Active</option><option value="archived">Archived</option><option value="all">Active and archived</option>
        </SelectSm>
      </div>
      <QueryView query={query} title="Couldn't load products">
        {data => {
          const rows = data.filter(p => mine(p.departmentId) && (show === "all" || (show === "active") === p.isActive));
          if (!rows.length) return <Card><EmptyState icon={Package} title="No products match" /></Card>;
          return (
            <Table>
              <thead><tr><Th>Product</Th><Th>Department</Th><Th>Price</Th><Th>Stock</Th><Th>Status</Th></tr></thead>
              <tbody>
                {rows.map(p => {
                  const d = depts.get(p.departmentId);
                  return (
                    <tr key={p.id} onClick={() => navigate(`/products/${p.id}`)} className="cursor-pointer hover:bg-surface/60">
                      <Td>
                        <Link to={`/products/${p.id}`} className="flex items-center gap-3" onClick={e => e.stopPropagation()}>
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-lg" aria-hidden>{productEmoji(p.slug, d?.slug as DeptSlug)}</span>
                          <span><span className="block font-medium">{p.name}</span><span className="text-xs text-muted">{p.unit}</span></span>
                        </Link>
                      </Td>
                      <Td><DeptBadge dept={d} /></Td>
                      <Td><Price price={p.price} mrp={p.mrp} /></Td>
                      <Td>{isService(p) ? <span className="text-muted">Service</span>
                        : <span className={p.stock === 0 ? "font-semibold text-danger" : p.stock <= p.lowStockAt ? "font-semibold text-warning" : ""}>{p.stock}</span>}</Td>
                      <Td>{p.isActive ? <Badge tone="brand">Active</Badge> : <Badge>Archived</Badge>}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          );
        }}
      </QueryView>
    </>
  );
}
