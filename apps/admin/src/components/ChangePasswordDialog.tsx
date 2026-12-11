import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "@bit/shared";
import { Button, Dialog, Input } from "@bit/ui";
import { useStaffAuth } from "../features/auth/staffStore";
import { useAction } from "../hooks";

const schema = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: z.string().min(8, "At least 8 characters"),
  confirm: z.string(),
}).refine(v => v.next === v.confirm, { message: "Passwords don't match", path: ["confirm"] });
type Form = z.infer<typeof schema>;

/** Any staff member changes their own password. Their other devices are logged out. */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { staff, setSession } = useStaffAuth();
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });
  const m = useAction((v: Form) => api.changeStaffPassword(v.current, v.next), {
    success: () => "Password changed. Other devices have been logged out.",
    onSuccess: ({ token }) => { setSession(staff!, token); onClose(); },
  });

  return (
    <Dialog open onOpenChange={o => !o && onClose()} title="Change password" className="max-w-sm">
      <form className="grid gap-3" onSubmit={handleSubmit(v => m.mutate(v))} noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" autoFocus error={errors.current?.message} {...register("current")} />
        <Input label="New password" type="password" autoComplete="new-password" error={errors.next?.message} {...register("next")} />
        <Input label="New password again" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register("confirm")} />
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={m.isPending}>Change password</Button>
        </div>
      </form>
    </Dialog>
  );
}
