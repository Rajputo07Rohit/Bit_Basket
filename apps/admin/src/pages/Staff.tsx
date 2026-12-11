import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api, type Staff as StaffT, type StaffRole } from "@bit/shared";
import { Badge, Button, ConfirmDialog, Dialog, Input, Select } from "@bit/ui";
import { PageHeader, QueryView, Table, Td, Th } from "../components/common";
import { ROLE_LABEL } from "../features/auth/staffStore";
import { useAction, useDepartments, useDeptMap, useMe, useStaffList } from "../hooks";

export default function Staff() {
  const q = useStaffList();
  const depts = useDeptMap();
  const me = useMe();
  const [editing, setEditing] = useState<StaffT | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffT | null>(null);
  const remove = useAction((s: StaffT) => api.deleteStaff(s.id), {
    invalidate: [["staff"], ["audit"]], success: (_r, s) => `${s.name} deleted`, onSuccess: () => setDeleting(null),
  });

  return (
    <>
      <PageHeader title="Staff" description="Who can log in to the admin app, and what they can see. Staff log in with their email and the password you set here."
        actions={<Button size="sm" onClick={() => setEditing("new")}><Plus className="size-4" /> Add staff</Button>} />
      <QueryView query={q} title="Couldn't load staff">
        {list => (
          <Table>
            <thead><tr><Th>Name</Th><Th>Role</Th><Th>Departments</Th><Th>Phone</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {list.map(s => (
                <tr key={s.id} className="hover:bg-surface/60">
                  <Td><span className="block font-medium">{s.name}{s.id === me.id && <span className="text-muted"> (you)</span>}</span><span className="text-xs text-muted">{s.email}</span></Td>
                  <Td>{ROLE_LABEL[s.role]}</Td>
                  <Td className="max-w-64 text-xs text-muted">{s.role === "dept_staff" ? s.departmentIds.map(id => depts.get(id)?.name ?? id).join(", ") : s.role === "delivery" ? "—" : "All"}</Td>
                  <Td>{s.phone}</Td>
                  <Td>
                    {!s.isActive ? <Badge>Disabled</Badge> : s.hasPassword === false ? <Badge tone="warning">No password</Badge> : <Badge tone="brand">Active</Badge>}
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}><Pencil className="size-3.5" /> Edit</Button>
                    {s.id !== me.id && (
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </QueryView>
      {deleting && (
        <ConfirmDialog open onOpenChange={o => !o && setDeleting(null)} danger
          title={`Delete ${deleting.name}?`}
          message={<>{deleting.email} will be logged out straight away and won't be able to log in again. Past orders and the audit log keep their history. To block someone only for a while, use <b>Edit</b> and untick “Can sign in” instead.</>}
          confirmLabel="Delete staff" loading={remove.isPending} onConfirm={() => remove.mutate(deleting)} />
      )}
      {editing && <StaffDialog staff={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

const ROLES: StaffRole[] = ["super_admin", "manager", "dept_staff", "delivery"];
const ROLE_HELP: Record<StaffRole, string> = {
  super_admin: "Everything, including staff, settings and the audit log.",
  manager: "Dashboard, orders, catalogue, students, payments, reports.",
  dept_staff: "Orders, products and stock for their departments only.",
  delivery: "Only the orders assigned to them.",
};

function StaffDialog({ staff, onClose }: { staff?: StaffT; onClose: () => void }) {
  const depts = useDepartments().data ?? [];
  const schema = z.object({
    name: z.string().trim().min(2, "At least 2 characters"),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: z.string().trim().regex(/^\d{10}$/, "10 digits"),
    role: z.enum(ROLES as [StaffRole, ...StaffRole[]]),
    departmentIds: z.array(z.string()),
    isActive: z.boolean(),
    // Required for a new account (or one that never had a password); otherwise only to reset it.
    password: z.string().refine(p => p === "" || p.length >= 8, "At least 8 characters")
      .refine(p => !!p || (!!staff && staff.hasPassword !== false), "Set a password so they can log in"),
  }).refine(v => v.role !== "dept_staff" || v.departmentIds.length > 0, { message: "Pick at least one department", path: ["departmentIds"] });
  type Form = z.infer<typeof schema>;

  const { register, handleSubmit, watch, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: staff?.name ?? "", email: staff?.email ?? "", phone: staff?.phone ?? "", role: staff?.role ?? "dept_staff",
      departmentIds: staff?.departmentIds ?? [], isActive: staff?.isActive ?? true, password: "",
    },
  });
  const role = watch("role");
  const m = useAction(({ password, ...v }: Form) => api.saveStaff({
    id: staff?.id, ...v, ...(password && { password }),
    departmentIds: v.role === "dept_staff" ? v.departmentIds : v.role === "delivery" ? [] : depts.map(d => d.id),
  }), { invalidate: [["staff"]], success: s => `${s.name} saved`, onSuccess: onClose });

  return (
    <Dialog open onOpenChange={o => !o && onClose()} title={staff ? `Edit ${staff.name}` : "Add staff"} className="max-w-lg">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleSubmit(v => m.mutate(v))} noValidate>
        <Input label="Name" error={errors.name?.message} {...register("name")} />
        <Input label="Phone" inputMode="numeric" error={errors.phone?.message} {...register("phone")} />
        <div className="sm:col-span-2"><Input label="Email (used to log in)" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} /></div>
        <div className="sm:col-span-2">
          <Input label={staff?.hasPassword !== false && staff ? "New password" : "Password"} type="password" autoComplete="new-password"
            hint={staff?.hasPassword !== false && staff ? "Leave empty to keep their current password. A new one logs them out everywhere." : "At least 8 characters. Tell them this password yourself."}
            error={errors.password?.message} {...register("password")} />
        </div>
        <div className="sm:col-span-2">
          <Select label="Role" hint={ROLE_HELP[role]} {...register("role")}>
            {ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </div>
        {role === "dept_staff" && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-xs font-medium">Departments</legend>
            <div className="flex flex-wrap gap-3">
              {depts.map(d => (
                <label key={d.id} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" value={d.id} className="size-4 accent-[var(--color-brand)]" {...register("departmentIds")} /> {d.name}
                </label>
              ))}
            </div>
            {errors.departmentIds && <p className="mt-1 text-xs text-danger">{errors.departmentIds.message}</p>}
          </fieldset>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="size-4 accent-[var(--color-brand)]" {...register("isActive")} /> Can sign in (untick to disable the account)
        </label>
        <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={m.isPending}>{staff ? "Save" : "Add staff"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
