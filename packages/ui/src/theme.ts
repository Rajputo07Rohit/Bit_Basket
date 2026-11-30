import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark" | "system";
export const THEME_KEY = "bitbasket-theme";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

const readMode = (): ThemeMode => {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch { return "system"; }
};

let mode: ThemeMode = typeof window === "undefined" ? "system" : readMode();

const resolve = (m: ThemeMode): "light" | "dark" => (m === "system" ? (media().matches ? "dark" : "light") : m);

function apply() {
  const dark = resolve(mode) === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#111827" : "#16A34A");
  listeners.forEach(l => l());
}

if (typeof window !== "undefined") {
  apply();
  media().addEventListener("change", () => { if (mode === "system") apply(); });
  // Keep tabs of the same app in sync.
  window.addEventListener("storage", e => { if (e.key === THEME_KEY) { mode = readMode(); apply(); } });
}

export function setTheme(next: ThemeMode) {
  mode = next;
  try { next === "system" ? localStorage.removeItem(THEME_KEY) : localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
  apply();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Current setting plus what it resolves to right now. */
export function useTheme() {
  const m = useSyncExternalStore(subscribe, () => mode, () => "system" as ThemeMode);
  const resolved = useSyncExternalStore(subscribe, () => resolve(mode), () => "light" as const);
  return { mode: m, resolved, setTheme };
}
