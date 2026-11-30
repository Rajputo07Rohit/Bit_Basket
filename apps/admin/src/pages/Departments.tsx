import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil } from "lucide-react";
import { api, formatPrice, isWithinHours, toPaise, toRupees, type Department } from "@bit/shared";
import { Badge, Button, Card, DeptIcon, Dialog, Input, cn } from "@bit/ui";
import { PageHeader, QueryView } from "../components/common";
import { useAction, useDepartments } from "../hooks";

const ICON_TONE: Record<string, string> = {
  print: "bg-print/10 text-print", stationery: "bg-stationery/10 text-stationery",
  hostel: "bg-hostel/10 text-hostel", food: "bg-food/10 text-food",
};

export default function Departments() {
  const q = useDepartments();
  const [editing, setEditing] = useState<Department | null>(null);
  const toggle = useAction((d: Department) => api.updateDepartment(d.id, { isOpen: !d.isOpen }), {
    invalidate: [["departments"]], success: d => `${d.name} is now ${d.isOpen ? "open" : "closed"}`,
  });

  return (
    <>
      <PageHeader title="Departments" description="Open or close a department instantly, or change its hours, delivery time and fee." />
      <QueryView query={q} title="Couldn't load departments">
        {depts => (
          <div className="grid gap-3 md:grid-cols-2">
            {depts.map(d => {
              const inHours = isWithinHours(d.opensAt, d.closesAt);
              return (
                <Card key={d.id} className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span className={cn("grid size-11 place-items-center rounded-xl", ICON_TONE[d.slug] ?? "bg-brand/10 text-brand")}><DeptIcon name={d.icon} className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">{d.name}</h2>
                      <p className="text-xs text-muted">{d.opensAt}–{d.closesAt} · ~{d.etaMinutes} min · {formatPrice(d.deliveryFee)} delivery</p>
                    </div>
                    <Badge tone={d.isOpen ? "brand" : "danger"}>{d.isOpen ? "Open" : "Closed"}</Badge>
                  </div>
                  {d.isOpen && !inHours && <p className="text-xs text-warning">Marked open, but it's outside its hours right now.</p>}
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(d)}><Pencil className="size-3.5" /> Edit</Button>
                    <Button size="sm" variant={d.isOpen ? "outline" : "primary"} loading={toggle.isPending && toggle.variables?.id === d.id}
                      onClick={() => toggle.mutate(d)}>{d.isOpen ? "Close now" : "Open now"}</Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </QueryView>
      {editing && <EditDept dept={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const schema = z.object({
  name: z.string().trim().min(1, "Required").max(60),
  opensAt: hhmm, closesAt: hhmm,
  etaMinutes: z.coerce.number<number>().int().min(1, "At least 1").max(600),
  deliveryFee: z.coerce.number<number>().min(0, "Can't be negative"),
}).refine(v => v.opensAt < v.closesAt, { message: "Must be after opening time", path: ["closesAt"] });
type Form = z.infer<typeof schema>;

function EditDept({ dept, onClose }: { dept: Department; onClose: () => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: dept.name, opensAt: dept.opensAt, closesAt: dept.closesAt, etaMinutes: dept.etaMinutes, deliveryFee: toRupees(dept.deliveryFee) },
  });
  const m = useAction((v: Form) => api.updateDepartment(dept.id, { ...v, deliveryFee: toPaise(v.deliveryFee) }), {
    invalidate: [["departments"]], success: d => `${d.name} saved`, onSuccess: onClose,
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()} title={`Edit ${dept.name}`}>
      <form className="grid grid-cols-2 gap-3" onSubmit={handleSubmit(v => m.mutate(v))} noValidate>
        <div className="col-span-2"><Input label="Name" error={errors.name?.message} {...register("name")} /></div>
        <Input label="Opens" type="time" error={errors.opensAt?.message} {...register("opensAt")} />
        <Input label="Closes" type="time" error={errors.closesAt?.message} {...register("closesAt")} />
        <Input label="Delivery time (min)" type="number" min={1} error={errors.etaMinutes?.message} {...register("etaMinutes")} />
        <Input label="Delivery fee (₹)" type="number" step="0.01" min={0} error={errors.deliveryFee?.message} {...register("deliveryFee")} />
        <div className="col-span-2 mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={m.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
