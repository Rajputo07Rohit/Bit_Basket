import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@bit/shared/types";
import { setAuthToken, setOnUnauthorized } from "@bit/shared";

interface AuthState {
  user: User | null;
  token: string | null;
  /** Mobile number waiting for OTP verification. */
  pendingPhone: string;
  setPendingPhone: (phone: string) => void;
  setSession: (user: User, token: string) => void;
  setUser: (user: User) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(persist((set) => ({
  user: null,
  token: null,
  pendingPhone: "",
  setPendingPhone: (pendingPhone) => set({ pendingPhone }),
  setSession: (user, token) => { setAuthToken(token); set({ user, token, pendingPhone: "" }); },
  setUser: (user) => set({ user }),
  logout: () => { setAuthToken(null); set({ user: null, token: null }); },
}), {
  name: "bitbasket-auth",
  onRehydrateStorage: () => (s) => { setAuthToken(s?.token ?? null); },
}));

// Expired session: sign out so the router sends them to the login page.
setOnUnauthorized(() => useAuth.getState().logout());

export const isProfileComplete = (u: User) => !!(u.name && u.rollNo && u.hostel && u.room && u.phone);
