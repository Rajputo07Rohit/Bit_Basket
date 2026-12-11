import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useLocation } from "react-router-dom";
import { Smartphone, Sparkles, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { api, DEMO_PHONE, USE_MOCK } from "@bit/shared";
import { Button, Input } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";

// Same cleanup as the server: spaces, dashes and a +91 or 0 in front are fine.
const schema = z.object({
  phone: z.string()
    .transform(s => s.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number")),
});
type Form = z.input<typeof schema>;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { pendingPhone, setPendingPhone } = useAuth();
  const { register, handleSubmit, formState: { errors } } = useForm<Form, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: { phone: pendingPhone },
  });

  const send = useMutation({
    mutationFn: (phone: string) => api.sendOtp(phone),
    onSuccess: (_d, phone) => {
      setPendingPhone(phone);
      toast.success("OTP sent by SMS");
      navigate("/verify", { state: location.state });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-3xl font-extrabold">Hey there 👋</h1>
      <p className="mt-1.5 text-sm text-muted">Enter your mobile number and we'll text you a 6-digit login code.</p>

      <form onSubmit={handleSubmit(v => send.mutate(v.phone))} className="mt-8 flex flex-col gap-4" noValidate>
        <Input label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" autoFocus
          placeholder="98765 43210" maxLength={14}
          error={errors.phone?.message} {...register("phone")} />
        <Button type="submit" loading={send.isPending && send.variables !== DEMO_PHONE} className="w-full">
          <Smartphone className="size-4" /> Send OTP
        </Button>
      </form>

      {USE_MOCK && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <button type="button" onClick={() => send.mutate(DEMO_PHONE)} disabled={send.isPending}
            className="group flex items-center gap-3 rounded-2xl border border-dashed border-brand/40 bg-brand-soft/50 p-3.5 text-left transition-colors hover:bg-brand-soft disabled:opacity-60">
            <span className="grid size-10 place-items-center rounded-xl bg-card text-brand shadow-card"><Sparkles className="size-5" /></span>
            <span className="flex-1">
              <span className="block text-sm font-bold">Try the demo account</span>
              <span className="text-xs text-muted">Aarav · Hostel 5 · has past orders</span>
            </span>
            <ArrowRight className="size-4 text-brand transition-transform group-hover:translate-x-0.5" />
          </button>
        </>
      )}

      {/* Full page load: the admin app is a separate app on the same site. */}
      <p className="mt-auto pt-10 text-center text-xs text-muted">Staff? <a href="/admin/login" className="font-medium text-brand">Log in to the admin app</a></p>
    </div>
  );
}
