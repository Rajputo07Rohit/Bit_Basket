import { create } from "zustand";
import { persist } from "zustand/middleware";
import { setActor, setAuthToken, setOnUnauthorized, type Staff, type StaffRole } from "@bit/shared";

interface StaffAuth {
  staff: Staff | null;
  token: string | null;
  setSession: (staff: Staff, token: string) => void;
  logout: () => void;
}

export const useStaffAuth = create<StaffAuth>()(persist((set) => ({
  staff: null,
  token: null,
  setSession: (staff, token) => { setActor(staff.name); setAuthToken(token); set({ staff, token }); },
  logout: () => { setActor("system"); setAuthToken(null); set({ staff: null, token: null }); },
}), {
  name: "bitbasket-staff",
  onRehydrateStorage: () => (s) => { if (s?.staff) setActor(s.staff.name); setAuthToken(s?.token ?? null); },
}));

// Expired or disabled session: drop it so the router sends them back to the login page.
setOnUnauthorized(() => useStaffAuth.getState().logout());

export const ROLE_LABEL: Record<StaffRole, string> = {
  super_admin: "Super admin", manager: "Manager", dept_staff: "Department staff", delivery: "Delivery",
};
