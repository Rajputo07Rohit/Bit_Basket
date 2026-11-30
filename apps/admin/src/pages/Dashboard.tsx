import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, PackageCheck } from "lucide-react";
import { api, formatDate, formatPrice, timeAgo } from "@bit/shared";
import { Card, CardHeader, EmptyState, StatusBadge } from "@bit/ui";
import { DEPT_SERIES, chartTooltip, rupeesAxis } from "../components/charts";
import { DeptBadge, PageHeader, QueryView, StatCard } from "../components/common";
import { useAdminDate, useDeptMap } from "../hooks";

export default function Dashboard() {
  const date = useAdminDate();
  const depts = useDeptMap();
  const q = useQuery({ queryKey: ["dashboard", date], queryFn: () => api.getDashboard(date), refetchInterval: 30_000 });
  const isToday = date === new Date().toLocaleDateString("en-CA");

  return (
    <>
      <PageHeader title="Dashboard" description={isToday ? "Today at a glance" : `Showing ${formatDate(`${date}T12:00:00+05:30`)}`} />
      <QueryView query={q} title="Couldn't load the dashboard">
        {s => (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Revenue" value={formatPrice(s.revenue)} change={s.change.revenue} />
              <StatCard label="Orders" value={s.orders} change={s.change.orders} />
              <StatCard label="Open orders" value={s.pending} change={s.change.pending} invert />
              <StatCard label="Average order" value={formatPrice(s.aov)} change={s.change.aov} />
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="xl:col-span-2">
                <CardHeader title="Revenue by department, last 7 days" />
                <div className="h-72">
                  <ResponsiveContainer>
                    <BarChart data={s.revenueByDept.map(d => ({ ...d, label: formatDate(`${d.date}T12:00:00+05:30`) }))}>
                      <CartesianGrid vertical={false} stroke="var(--color-line)" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--color-muted)" />
                      <YAxis tickFormatter={rupeesAxis} tickLine={false} axisLine={false} fontSize={12} width={48} stroke="var(--color-muted)" />
                      <Tooltip formatter={(v) => formatPrice(Number(v))} {...chartTooltip} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                      {DEPT_SERIES.map(d => <Bar key={d.key} dataKey={d.key} name={d.label} stackId="a" fill={d.color} maxBarSize={44} />)}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card>
                <CardHeader title="Low stock" action={<Link to="/inventory" className="text-xs font-semibold text-brand">Inventory</Link>} />
                {s.lowStock.length ? (
                  <ul className="divide-y divide-line">
                    {s.lowStock.map(p => (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <AlertTriangle className={p.stock === 0 ? "size-4 shrink-0 text-danger" : "size-4 shrink-0 text-warning"} />
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span className={p.stock === 0 ? "font-semibold text-danger" : "font-semibold"}>{p.stock === 0 ? "Out" : `${p.stock} left`}</span>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState icon={PackageCheck} title="All stocked up" className="py-6" />}
              </Card>
            </div>

            <Card>
              <CardHeader title="Recent orders" action={<Link to="/orders" className="text-xs font-semibold text-brand">Live orders</Link>} />
              <ul className="divide-y divide-line">
                {s.recentOrders.map(o => (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm hover:bg-surface/60">
                      <span className="w-20 font-semibold">{o.orderNo}</span>
                      <DeptBadge dept={depts.get(o.departmentId)} />
                      <StatusBadge status={o.status} />
                      <span className="text-muted">{timeAgo(o.createdAt)}</span>
                      <span className="ml-auto font-semibold tabular-nums">{formatPrice(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
      </QueryView>
    </>
  );
}
