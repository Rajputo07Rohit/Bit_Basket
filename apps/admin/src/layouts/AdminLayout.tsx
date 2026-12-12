import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, HardDrive, KeyRound, LogOut, Menu, Volume2, VolumeX, Zap } from "lucide-react";
import { api, USE_MOCK, type Order } from "@bit/shared";
import { Button, Logo as BrandLogo, Sheet, ThemeToggle, cn } from "@bit/ui";
import { ChangePasswordDialog } from "../components/ChangePasswordDialog";
import { StoreSwitch } from "../components/StoreSwitch";
import { manyDeliveriesAlert, manyOrdersAlert, newDeliveryAlert, newOrderAlert, setSoundOn, useOrderAlerts, useSoundOn } from "../components/alerts";
import { ROLE_LABEL, useStaffAuth } from "../features/auth/staffStore";
import { useDeptMap } from "../hooks";
import { NAV } from "../nav";

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const role = useStaffAuth(s => s.staff?.role);
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.filter(n => role && n.roles.includes(role)).map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === "/"} onClick={onNavigate}
          className={({ isActive }) => cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
            isActive ? "bg-brand-soft font-semibold text-brand-dark" : "text-muted hover:bg-surface hover:text-ink")}>
          <Icon className="size-4" aria-hidden /> {label}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Orders waiting to be accepted, for roles that handle them. Polls every 10 s and reads new
 * orders out loud (riders hear about deliveries assigned to them instead).
 */
function NewOrdersBell() {
  const role = useStaffAuth(s => s.staff?.role);
  const rider = role === "delivery";
  const depts = useDeptMap();
  const q = useQuery({ queryKey: ["orders", "new-count"], queryFn: () => api.getOrders({ status: ["placed"] }), enabled: !!role && !rider, refetchInterval: 10_000 });
  const mine = useQuery({ queryKey: ["orders", "mine-delivery"], queryFn: () => api.getOrders({ status: ["ready", "out_for_delivery"] }), enabled: rider, refetchInterval: 15_000 });
  const deptName = useCallback((o: Order) => depts.get(o.departmentId)?.name, [depts]);
  const describe = useCallback((o: Order) => newOrderAlert(deptName)(o), [deptName]);
  useOrderAlerts(rider ? undefined : q.data, describe, manyOrdersAlert);
  useOrderAlerts(rider ? mine.data : undefined, newDeliveryAlert, manyDeliveriesAlert);
  const n = q.data?.length ?? 0;
  if (!role || rider) return null;
  return (
    <Link to="/orders" aria-label={n ? `${n} new orders` : "No new orders"} title={n ? `${n} new orders` : "No new orders"}
      className="relative grid size-8 place-items-center rounded-lg text-ink hover:bg-surface">
      <Bell className="size-5" />
      {n > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}

function SoundToggle({ className }: { className?: string }) {
  const on = useSoundOn();
  return (
    <Button variant="ghost" size="sm" className={className} onClick={() => setSoundOn(!on)}
      aria-pressed={on} aria-label={on ? "Turn voice alerts off" : "Turn voice alerts on"} title={on ? "Voice alerts on" : "Voice alerts off"}>
      {on ? <Volume2 className="size-4" /> : <VolumeX className="size-4 text-muted" />}
    </Button>
  );
}

const MB = 1024 * 1024;
/** Managers see a warning once the database reaches 400 MB (checked every 5 minutes). */
function StorageAlert() {
  const role = useStaffAuth(s => s.staff?.role);
  const enabled = role === "super_admin" || role === "manager";
  const q = useQuery({ queryKey: ["storage"], queryFn: () => api.getStorage(), enabled, refetchInterval: 5 * 60_000, staleTime: 60_000 });
  const r = q.data;
  const full = !!r && r.usedBytes >= r.alertAtBytes;
  const paused = !!r && r.usedBytes >= r.pauseUploadsAtBytes;
  useEffect(() => {
    if (!full) return;
    try { if (sessionStorage.getItem("bb-storage-warned")) return; sessionStorage.setItem("bb-storage-warned", "1"); } catch { /* ignore */ }
    toast.warning(`Storage is almost full: ${(r!.usedBytes / MB).toFixed(0)} MB of ${(r!.limitBytes / MB).toFixed(0)} MB used.`, { duration: 10_000 });
  }, [full, r]);
  if (!enabled || !full) return null;
  return (
    <div role="alert" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm lg:px-6", paused ? "border-danger/30 bg-danger/10 text-danger" : "border-warning/30 bg-warning/10 text-warning")}>
      <HardDrive className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 font-medium text-ink">
        {paused ? "Storage is full: students can't upload print files." : "Storage is almost full."}{" "}
        {(r.usedBytes / MB).toFixed(0)} MB of {(r.limitBytes / MB).toFixed(0)} MB used{!paused && `; print uploads pause at ${(r.pauseUploadsAtBytes / MB).toFixed(0)} MB`}.
      </span>
      <Link to="/storage" className="font-semibold underline">Free up space</Link>
    </div>
  );
}

const Logo = () => <BrandLogo sub="Admin" className="px-3" markClassName="size-8" />;

export function AdminLayout() {
  const { staff, logout } = useStaffAuth();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  if (!staff) return <Navigate to="/login" replace state={{ from: pathname }} />;

  return (
    <div className="min-h-dvh bg-surface lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-6 border-r border-line bg-card py-4 lg:flex">
        <Logo />
        <div className="flex-1 overflow-y-auto px-3"><SidebarNav /></div>
      </aside>

      <Sheet side="left" open={drawer} onOpenChange={setDrawer} title={<Logo />} className="w-[85vw] max-w-72">
        <SidebarNav onNavigate={() => setDrawer(false)} />
        {/* Top-bar extras that do not fit on phones */}
        <div className="mt-6 flex flex-col gap-3 border-t border-line pt-4 sm:hidden">
          <div className="flex items-center justify-between px-3"><span className="text-xs text-muted">Theme</span><ThemeToggle compact /></div>
          {USE_MOCK && (
            <Button variant="outline" size="sm" className="mx-3"><Zap className="size-3.5 text-warning" /> Simulate new order</Button>
          )}
          <p className="px-3 text-xs text-muted">{staff.name} · {ROLE_LABEL[staff.role]}</p>
          <Button variant="outline" size="sm" className="mx-3" onClick={() => { setDrawer(false); setChangingPw(true); }}>
            <KeyRound className="size-3.5" /> Change password
          </Button>
        </div>
      </Sheet>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-card/95 px-4 backdrop-blur lg:px-6">
        <Button variant="ghost" size="sm" className="lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu className="size-5" /></Button>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="Date"
          className="h-8 w-32 min-w-0 rounded-lg border border-line bg-card px-2 text-xs sm:w-auto" />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {USE_MOCK && (
            <Button variant="outline" size="sm" className="max-sm:hidden" title="Dev only — built with the Live orders board">
              <Zap className="size-3.5 text-warning" /> <span className="max-lg:sr-only">Simulate new order</span>
            </Button>
          )}
          <StoreSwitch />
          <ThemeToggle compact className="max-sm:hidden" />
          <SoundToggle />
          <NewOrdersBell />
          <div className="hidden text-right leading-tight md:block">
            <p className="text-xs font-semibold">{staff.name}</p>
            <p className="text-[11px] text-muted">{ROLE_LABEL[staff.role]}</p>
          </div>
          <Button variant="ghost" size="sm" className="max-sm:hidden" aria-label="Change password" title="Change password" onClick={() => setChangingPw(true)}><KeyRound className="size-4" /></Button>
          <Button variant="ghost" size="sm" aria-label="Log out" onClick={logout}><LogOut className="size-4" /></Button>
        </div>
      </header>
      <StorageAlert />

      <main className="px-4 py-6 lg:px-6">
        <Outlet context={{ date }} />
      </main>
      {changingPw && <ChangePasswordDialog onClose={() => setChangingPw(false)} />}
    </div>
  );
}
