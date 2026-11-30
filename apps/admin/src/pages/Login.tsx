import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, DEMO_OTP, USE_MOCK } from "@bit/shared";
import { Button, Card, Input, Logo, ThemeToggle } from "@bit/ui";
import { useStaffAuth } from "../features/auth/staffStore";
import { homeFor } from "../nav";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email") });
type Form = z.infer<typeof schema>;

const RESEND_AFTER = 30;

/**
 * Staff log in with their email and a 6-digit code sent to it (no passwords).
 * The shared login page (/login) sends the code itself and opens this page at the code step
 * with ?email=…&sent=1.
 */
export default function Login() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const setSession = useStaffAuth(s => s.setSession);
  const [params] = useSearchParams();
  const preset = params.get("email")?.trim().toLowerCase() ?? "";
  const [email, setEmail] = useState<string | null>(params.get("sent") === "1" && preset ? preset : null);
  const [otp, setOtp] = useState("");
  const [left, setLeft] = useState(email ? RESEND_AFTER : 0);
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { email: preset },
  });

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const send = useMutation({
    mutationFn: (to: string) => api.staffLogin(to),
    onSuccess: (_d, to) => { setEmail(to); setOtp(""); setLeft(RESEND_AFTER); toast.success(`Code sent to ${to}`); },
    onError: (e: Error) => toast.error(e.message),
  });
  const verify = useMutation({
    mutationFn: () => api.staffVerifyOtp(email!, otp),
    onSuccess: ({ staff, token }) => { setSession(staff, token); navigate(from ?? homeFor(staff.role), { replace: true }); },
    onError: (e: Error) => { toast.error(e.message); setOtp(""); },
  });

  return (
    <div className="relative grid min-h-dvh place-items-center bg-surface bg-[radial-gradient(ellipse_at_top,var(--color-brand-soft),transparent_60%)] px-4">
      <ThemeToggle compact className="absolute top-4 right-4" />
      <Card className="w-full max-w-sm p-6 shadow-xl sm:p-8">
        <Logo sub="Admin" className="mb-6" markClassName="size-10" />

        {!email ? (
          <form key="email" onSubmit={handleSubmit(v => send.mutate(v.email))} className="flex flex-col gap-4" noValidate>
            <p className="text-sm text-muted">Enter your staff email. We'll send you a 6-digit code.</p>
            <Input label="Email" type="email" autoComplete="username" autoFocus error={errors.email?.message} {...register("email")} />
            <Button type="submit" loading={send.isPending}>Send code</Button>
            {/* Full page load: the shop is a separate app on the same site. */}
            <a href="/login" className="text-center text-xs text-muted hover:text-brand">Student? Log in to the shop</a>
          </form>
        ) : (
          <form key="otp" onSubmit={e => { e.preventDefault(); verify.mutate(); }} className="flex flex-col gap-4">
            <p className="text-sm text-muted">Enter the 6-digit code sent to <span className="font-medium text-ink">{email}</span>. It expires in 5 minutes.</p>
            <Input label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
              value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ""))} />
            <Button type="submit" loading={verify.isPending} disabled={otp.length !== 6}>Verify and log in</Button>
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => { setEmail(null); setOtp(""); }}>Use a different email</Button>
              <Button variant="ghost" size="sm" disabled={left > 0} loading={send.isPending} onClick={() => send.mutate(email)}>
                {left > 0 ? `Resend in ${left}s` : "Resend code"}
              </Button>
            </div>
          </form>
        )}

        {USE_MOCK && (
          <p className="mt-6 rounded-lg bg-accent/20 p-3 text-xs text-ink">
            Demo build only: <b>admin@bitbasket.in</b>, code <b>{DEMO_OTP}</b>.
          </p>
        )}
      </Card>
    </div>
  );
}
