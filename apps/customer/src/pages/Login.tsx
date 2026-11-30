import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useLocation } from "react-router-dom";
import { Mail, Sparkles, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { api, USE_MOCK } from "@bit/shared";
import { Button, Input } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";

const DEMO_EMAIL = "21bcs1234@bitmesra.ac.in";

// Any email: the server decides whether it's a student (shop) or staff (admin app).
const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
});
type Form = z.infer<typeof schema>;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { pendingEmail, setPendingEmail } = useAuth();
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { email: pendingEmail },
  });

  /** Staff are sent to the admin app's login; students get a code here. */
  const send = useMutation({
    mutationFn: async (email: string) => {
      const { kind } = await api.identify(email);
      if (kind === "staff") await api.staffLogin(email);
      else await api.sendOtp(email);
      return kind;
    },
    onSuccess: (kind, email) => {
      if (kind === "staff") {
        // Full page load: the admin app is a separate app on the same site.
        window.location.assign(`/admin/login?email=${encodeURIComponent(email)}&sent=1`);
        return;
      }
      setPendingEmail(email);
      toast.success("OTP sent to your college email");
      navigate("/verify", { state: location.state });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-3xl font-extrabold">Hey there 👋</h1>
      <p className="mt-1.5 text-sm text-muted">Enter your email and we'll send you a 6-digit login code. No password needed.</p>

      <form onSubmit={handleSubmit(v => send.mutate(v.email))} className="mt-8 flex flex-col gap-4" noValidate>
        <Input label="Email" type="email" inputMode="email" autoComplete="email" autoFocus
          placeholder="you@example.com"
          error={errors.email?.message} {...register("email")} />
        <Button type="submit" loading={send.isPending && send.variables !== DEMO_EMAIL} className="w-full">
          <Mail className="size-4" /> Continue
        </Button>
      </form>

      {USE_MOCK && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <button type="button" onClick={() => send.mutate(DEMO_EMAIL)} disabled={send.isPending}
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

      <p className="mt-auto pt-10 text-center text-xs text-muted">Staff: use the email your admin added for you.</p>
    </div>
  );
}
