import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import { api, formatDate, formatPrice, type DeptSlug } from "@bit/shared";
import { Button, Card, CardHeader } from "@bit/ui";
import { PageHeader, QueryView, Segmented, StatCard, Table, Td, Th } from "../components/common";
import { DEPT_SERIES, chartTooltip, rupeesAxis } from "../components/charts";

const RANGES = [{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }] as const;
type Range = typeof RANGES[number]["value"];
const label = (d: string) => formatDate(`${d}T12:00:00+05:30`);

export default function Reports() {
  const [days, setDays] = useState<Range>("14");
  const q = useQuery({ queryKey: ["stats", days], queryFn: () => api.getStats({ days: Number(days) }) });

  const totals = useMemo(() => {
    const t = Object.fromEntries(DEPT_SERIES.map(d => [d.key, { revenue: 0, orders: 0 }])) as Record<DeptSlug, { revenue: number; orders: number }>;
    (q.data ?? []).forEach(day => DEPT_SERIES.forEach(({ key }) => { t[key].revenue += day.byDept[key].revenue; t[key].orders += day.byDept[key].orders; }));
    const revenue = Object.values(t).reduce((s, x) => s + x.revenue, 0);
    const orders = Object.values(t).reduce((s, x) => s + x.orders, 0);
    return { byDept: t, revenue, orders, aov: orders ? Math.round(revenue / orders) : 0 };
  }, [q.data]);

  const exportCsv = () => {
    const rows = [["date", ...DEPT_SERIES.flatMap(d => [`${d.key}_orders`, `${d.key}_revenue_rupees`])]];
    (q.data ?? []).forEach(day => rows.push([day.date, ...DEPT_SERIES.flatMap(d => [String(day.byDept[d.key].orders), (day.byDept[d.key].revenue / 100).toFixed(2)])]));
    const url = URL.createObjectURL(new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `bitbasket-sales-${days}d.csv` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="Reports" description="Sales by department. Cancelled and unpaid online orders are left out."
        actions={<>
          <Segmented value={days} onChange={setDays} options={[...RANGES]} />
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!q.data?.length}><Download className="size-3.5" /> CSV</Button>
        </>} />
      <QueryView query={q} title="Couldn't load reports">
        {data => (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <StatCard label="Revenue" value={formatPrice(totals.revenue)} />
              <StatCard label="Orders" value={totals.orders} />
              <StatCard label="Average order" value={formatPrice(totals.aov)} />
            </div>
            <Card>
              <CardHeader title="Daily revenue" />
              <div className="h-80">
                <ResponsiveContainer>
                  <AreaChart data={data.map(d => ({ label: label(d.date), ...Object.fromEntries(DEPT_SERIES.map(s => [s.key, d.byDept[s.key].revenue])) }))}>
                    <CartesianGrid vertical={false} stroke="var(--color-line)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--color-muted)" minTickGap={16} />
                    <YAxis tickFormatter={rupeesAxis} tickLine={false} axisLine={false} fontSize={12} width={48} stroke="var(--color-muted)" />
                    <Tooltip formatter={v => formatPrice(Number(v))} {...chartTooltip} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                    {DEPT_SERIES.map(s => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="a" stroke={s.color} fill={s.color} fillOpacity={0.25} />)}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Table>
              <thead><tr><Th>Department</Th><Th className="text-right">Orders</Th><Th className="text-right">Revenue</Th><Th className="text-right">Average order</Th><Th className="text-right">Share</Th></tr></thead>
              <tbody>
                {DEPT_SERIES.map(({ key, label: name, color }) => {
                  const t = totals.byDept[key];
                  return (
                    <tr key={key}>
                      <Td><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: color }} />{name}</span></Td>
                      <Td className="text-right tabular-nums">{t.orders}</Td>
                      <Td className="text-right tabular-nums">{formatPrice(t.revenue)}</Td>
                      <Td className="text-right tabular-nums">{formatPrice(t.orders ? Math.round(t.revenue / t.orders) : 0)}</Td>
                      <Td className="text-right tabular-nums">{totals.revenue ? Math.round((t.revenue / totals.revenue) * 100) : 0}%</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </QueryView>
    </>
  );
}
