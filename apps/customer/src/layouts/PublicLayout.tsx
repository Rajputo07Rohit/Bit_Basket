import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Logo, buttonClass } from "@bit/ui";
import { BUSINESS, showPhone, telLink } from "../contact";
import { useAuth } from "../features/auth/authStore";
import { PublicLinks } from "./PublicLinks";
import { TopBar } from "./TopBar";

/** Pages anyone can read without logging in: prices, contact and policies. */
export function PublicLayout() {
  const user = useAuth(s => s.user);
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <TopBar />
      <header className="border-b border-line/70 bg-card">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" aria-label="BitBasket home"><Logo /></Link>
          <Link to={user ? "/" : "/login"} className={buttonClass({ size: "sm" })}>{user ? "Go to shop" : "Log in"}</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 md:py-10"><Outlet /></main>
      <footer className="border-t border-line/70 bg-card px-4 py-6 text-center text-xs text-muted">
        <PublicLinks />
        <p className="mt-4">{BUSINESS.name} · {BUSINESS.address}</p>
        <p className="mt-1"><a href={telLink(BUSINESS.phone)} className="hover:underline">{showPhone(BUSINESS.phone)}</a> · <a href={`mailto:${BUSINESS.email}`} className="hover:underline">{BUSINESS.email}</a></p>
      </footer>
    </div>
  );
}
