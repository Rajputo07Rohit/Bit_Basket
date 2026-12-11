import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, DEMO_PASSWORD, USE_MOCK } from "@bit/shared";
import { Button, Card, Input, Logo, ThemeToggle } from "@bit/ui";
import { useStaffAuth } from "../features/auth/staffStore";
import { homeFor } from "../nav";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type Form = z.infer<typeof schema>;

/** Staff log in with email and password. A super admin sets passwords on the Staff page. */
export default function Login() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const setSession = useStaffAuth(s => s.setSession);
  const { register, handleSubmit, resetField, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const login = useMutation({
    mutationFn: (v: Form) => api.staffLogin(v.email, v.password),
    onSuccess: ({ staff, token }) => { setSession(staff, token); navigate(from ?? homeFor(staff.role), { replace: true }); },
    onError: (e: Error) => { toast.error(e.message); resetField("password"); },
  });

  return (
    <div className="relative grid min-h-dvh place-items-center bg-surface bg-[radial-gradient(ellipse_at_top,var(--color-brand-soft),transparent_60%)] px-4">
      <ThemeToggle compact className="absolute top-4 right-4" />
      <Card className="w-full max-w-sm p-6 shadow-xl sm:p-8">
        <Logo sub="Admin" className="mb-6" markClassName="size-10" />
        <form onSubmit={handleSubmit(v => login.mutate(v))} className="flex flex-col gap-4" noValidate>
          <Input label="Email" type="email" autoComplete="username" autoFocus error={errors.email?.message} {...register("email")} />
          <Input label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
          <Button type="submit" loading={login.isPending}>Log in</Button>
          <p className="text-center text-xs text-muted">Forgot your password? Ask a super admin to reset it.</p>
          {/* Full page load: the shop is a separate app on the same site. */}
          <a href="/login" className="text-center text-xs text-muted hover:text-brand">Student? Log in to the shop</a>
        </form>

        {USE_MOCK && (
          <p className="mt-6 rounded-lg bg-accent/20 p-3 text-xs text-ink">
            Demo build only: <b>admin@bitbasket.in</b>, password <b>{DEMO_PASSWORD}</b>.
          </p>
        )}
      </Card>
    </div>
  );
}
