import { useNavigate, Link } from "react-router-dom";
import { LogOut, RotateCcw, HelpCircle, ChevronRight, Pencil } from "lucide-react";
import { resetDb, USE_MOCK } from "@bit/shared";
import { Button, Card, ThemeToggle } from "@bit/ui";
import { useAuth } from "../features/auth/authStore";
import { useCart } from "../features/cart/cartStore";

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const clearCart = useCart(s => s.clear);
  if (!user) return null;

  const rows: [string, string][] = [
    ["Roll no.", user.rollNo], ["Phone", user.phone], ["Address", `${user.hostel} · Room ${user.room}`],
  ];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="flex items-center gap-4 rounded-card bg-linear-to-br from-brand-light to-brand-dark p-5 text-white shadow-float">
        <span className="grid size-14 place-items-center rounded-full bg-white/20 font-display text-2xl font-extrabold ring-2 ring-white/40">{user.name.charAt(0)}</span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold">{user.name}</h1>
          <p className="truncate text-sm opacity-90">{user.email}</p>
        </div>
      </div>
      <Card>
        <dl className="divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-muted">{k}</dt><dd className="truncate text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <Link to="/profile/setup" className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand"><Pencil className="size-3.5" /> Edit details</Link>
      </Card>
      <Card className="flex items-center justify-between gap-3">
        <span className="font-medium">Appearance</span>
        <ThemeToggle />
      </Card>


      <Card className="p-0">
        <Link to="/help" className="flex items-center gap-3 px-3 py-3"><HelpCircle className="size-5 text-muted" /> <span className="flex-1">Help & support</span><ChevronRight className="size-4 text-muted" /></Link>
      </Card>

      <Button variant="outline" onClick={() => { logout(); clearCart(); navigate("/login", { replace: true }); }}>
        <LogOut className="size-4" /> Log out
      </Button>

      {USE_MOCK && (
        <Button variant="ghost" className="text-danger" onClick={() => { clearCart(); resetDb(); }}>
          <RotateCcw className="size-4" /> Reset demo data
        </Button>
      )}
    </div>
  );
}
