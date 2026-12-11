import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, DEMO_OTP, USE_MOCK } from "@bit/shared";
import { Button } from "@bit/ui";
import { OtpInput } from "../features/auth/OtpInput";
import { useAuth } from "../features/auth/authStore";

const RESEND_AFTER = 30;

export default function VerifyOtp() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const { pendingPhone: phone, setSession } = useAuth();
  const [otp, setOtp] = useState("");
  const [left, setLeft] = useState(RESEND_AFTER);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const verify = useMutation({
    mutationFn: (code: string) => api.verifyOtp(phone, code),
    onSuccess: ({ user, token }) => { setSession(user, token); navigate(from, { replace: true }); },
    onError: (e: Error) => { toast.error(e.message); setOtp(""); },
  });
  const resend = useMutation({
    mutationFn: () => api.sendOtp(phone),
    onSuccess: () => { toast.success("New OTP sent"); setLeft(RESEND_AFTER); },
    onError: (e: Error) => toast.error(e.message),
  });

  // Submit as soon as all six digits are in.
  useEffect(() => {
    if (/^\d{6}$/.test(otp) && !verify.isPending) verify.mutate(otp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  if (!phone) return <Navigate to="/login" replace />;

  return (
    <div className="flex flex-col">
      <h1 className="text-3xl font-extrabold">Check your SMS 📱</h1>
      <p className="mt-1.5 text-sm text-muted">
        We sent a 6-digit code to <span className="font-medium text-ink tabular-nums">+91 {phone}</span> · <Link to="/login" className="font-medium text-brand">Change</Link>
      </p>

      <form className="mt-8 flex flex-col gap-5" onSubmit={e => { e.preventDefault(); verify.mutate(otp); }}>
        <OtpInput value={otp} onChange={setOtp} error={verify.isError} disabled={verify.isPending} />
        {USE_MOCK && (
          <button type="button" onClick={() => setOtp(DEMO_OTP)}
            className="self-center rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark hover:bg-brand-soft/70">
            Demo: tap to fill {DEMO_OTP}
          </button>
        )}
        <Button type="submit" loading={verify.isPending} disabled={!/^\d{6}$/.test(otp)} className="w-full">Verify</Button>
      </form>

      <div className="mt-6 text-center text-sm text-muted">
        {left > 0 ? <>Resend OTP in <span className="tabular-nums">0:{String(left).padStart(2, "0")}</span></>
          : <Button variant="ghost" size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>Resend OTP</Button>}
      </div>
    </div>
  );
}
