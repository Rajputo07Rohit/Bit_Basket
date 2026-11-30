import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, HOSTELS } from "@bit/shared";
import { Button, Input, Select } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  rollNo: z.string().trim().min(4, "Enter your roll number"),
  hostel: z.string().min(1, "Choose your hostel"),
  room: z.string().trim().regex(/^[A-Za-z]?\d{1,4}[A-Za-z]?$/, "Enter a room number like 204"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number"),
});
type Form = z.infer<typeof schema>;

export default function CompleteProfile() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name, rollNo: user?.rollNo, hostel: user?.hostel, room: user?.room, phone: user?.phone },
  });

  const save = useMutation({
    mutationFn: (v: Form) => api.updateProfile(user!.id, v),
    onSuccess: (u) => { setUser(u); toast.success("Profile saved"); navigate("/", { replace: true }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Almost there 🎉</h1>
      <p className="mt-1 text-sm text-muted">Tell us where to deliver. You only do this once.</p>
      <form onSubmit={handleSubmit(v => save.mutate(v))} className="mt-6 flex flex-col gap-4" noValidate>
        <Input label="Full name" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Input label="Roll number" placeholder="BTECH/10234/21" error={errors.rollNo?.message} {...register("rollNo")} />
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Select label="Hostel" error={errors.hostel?.message} {...register("hostel")}>
            <option value="">Select</option>
            {HOSTELS.map(h => <option key={h}>{h}</option>)}
          </Select>
          <Input label="Room" inputMode="numeric" error={errors.room?.message} {...register("room")} />
        </div>
        <Input label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10}
          error={errors.phone?.message} {...register("phone")} />
        <Button type="submit" loading={save.isPending} className="mt-2 w-full">Save and continue</Button>
      </form>
    </div>
  );
}
