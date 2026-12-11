import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap } from "lucide-react";
import { api, formatPrice, type User } from "@bit/shared";
import { Badge, Button, Card, ConfirmDialog, EmptyState } from "@bit/ui";
import { PageHeader, QueryView, SearchBox, Table, Td, Th } from "../components/common";
import { useAction } from "../hooks";

export default function Students() {
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<User | null>(null);
  const query = useQuery({ queryKey: ["users", q], queryFn: () => api.getUsers({ q: q || undefined }), placeholderData: p => p });
  const m = useAction((u: User) => api.setCodBlocked(u.id, !u.codBlocked), {
    invalidate: [["users"]], success: u => `Cash on delivery ${u.codBlocked ? "blocked" : "allowed"} for ${u.name || u.phone}`,
    onSuccess: () => setConfirm(null),
  });

  return (
    <>
      <PageHeader title="Students" description="Everyone who has signed in with their mobile number." />
      <div className="mb-4"><SearchBox value={q} onChange={setQ} placeholder="Name, phone or roll no" /></div>
      <QueryView query={query} title="Couldn't load students">
        {users => !users.length ? <Card><EmptyState icon={GraduationCap} title="No students match" /></Card> : (
          <Table>
            <thead><tr><Th>Student</Th><Th>Roll no</Th><Th>Hostel</Th><Th>Phone</Th><Th className="text-right">Orders</Th><Th className="text-right">Spent</Th><Th>Cash on delivery</Th></tr></thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} className="hover:bg-surface/60">
                  <Td><span className="block font-medium">{u.name || <span className="text-muted">Profile not completed</span>}</span>{u.email && <span className="text-xs text-muted">{u.email}</span>}</Td>
                  <Td>{u.rollNo || "—"}</Td>
                  <Td>{u.hostel ? `${u.hostel}, ${u.room}` : "—"}</Td>
                  <Td>{u.phone ? <a className="text-brand" href={`tel:${u.phone}`}>{u.phone}</a> : "—"}</Td>
                  <Td className="text-right tabular-nums">{u.orderCount ?? "—"}</Td>
                  <Td className="text-right tabular-nums">{u.totalSpent != null ? formatPrice(u.totalSpent) : "—"}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      {u.codBlocked ? <Badge tone="danger">Blocked</Badge> : <Badge tone="brand">Allowed</Badge>}
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(u)}>{u.codBlocked ? "Allow" : "Block"}</Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </QueryView>
      {confirm && (
        <ConfirmDialog open onOpenChange={o => !o && setConfirm(null)} danger={!confirm.codBlocked}
          title={`${confirm.codBlocked ? "Allow" : "Block"} cash on delivery for ${confirm.name || confirm.phone}?`}
          message={confirm.codBlocked ? "They'll be able to choose cash on delivery again." : "They'll have to pay online for new orders. Use this for students who refuse COD orders."}
          confirmLabel={confirm.codBlocked ? "Allow COD" : "Block COD"} loading={m.isPending} onConfirm={() => m.mutate(confirm)} />
      )}
    </>
  );
}
