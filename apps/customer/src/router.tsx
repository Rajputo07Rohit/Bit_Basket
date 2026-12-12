import { createBrowserRouter, Navigate, Outlet, useLocation } from "react-router-dom";
import type { ComponentType } from "react";
import { AppLayout } from "./layouts/AppLayout";
import { AuthLayout } from "./layouts/AuthLayout";
import { PublicLayout } from "./layouts/PublicLayout";
import { RouteError } from "./layouts/RouteError";
import { isProfileComplete, useAuth } from "./features/auth/authStore";

const page = (load: () => Promise<{ default: ComponentType }>) => () => load().then(m => ({ Component: m.default }));

/** Logged-in students only. Incomplete profiles go to /profile/setup first. */
function RequireAuth({ allowIncomplete = false }: { allowIncomplete?: boolean }) {
  const user = useAuth(s => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!allowIncomplete && !isProfileComplete(user)) return <Navigate to="/profile/setup" replace />;
  return <Outlet />;
}

/** Login screens bounce back home when already signed in. */
function GuestOnly() {
  const user = useAuth(s => s.user);
  return user ? <Navigate to="/" replace /> : <Outlet />;
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          {
            element: <GuestOnly />,
            children: [
              { path: "/login", lazy: page(() => import("./pages/Login")) },
              { path: "/verify", lazy: page(() => import("./pages/VerifyOtp")) },
            ],
          },
          {
            element: <RequireAuth allowIncomplete />,
            children: [{ path: "/profile/setup", lazy: page(() => import("./pages/CompleteProfile")) }],
          },
        ],
      },
      {
        // Open to everyone: Cashfree checks these before approving the site.
        element: <PublicLayout />,
        children: [
          { path: "/price-list", lazy: page(() => import("./pages/PriceList")) },
          { path: "/contact", lazy: page(() => import("./pages/Contact")) },
          { path: "/terms", lazy: page(() => import("./pages/Terms")) },
          { path: "/refunds", lazy: page(() => import("./pages/Refunds")) },
          { path: "/privacy", lazy: page(() => import("./pages/Privacy")) },
        ],
      },
      {
        // Printable invoice: no app header or tabs, so the PDF is just the invoice.
        element: <RequireAuth />,
        children: [{ path: "/orders/:id/invoice", lazy: page(() => import("./pages/Invoice")) }],
      },
      {
        element: <RequireAuth />,
        children: [{
          element: <AppLayout />,
          children: [
            { path: "/", lazy: page(() => import("./pages/Home")) },
            { path: "/c/:slug", lazy: page(() => import("./pages/Category")) },
            { path: "/p/:slug", lazy: page(() => import("./pages/ProductDetail")) },
            { path: "/search", lazy: page(() => import("./pages/Search")) },
            { path: "/print", lazy: page(() => import("./pages/Print")) },
            { path: "/cart", lazy: page(() => import("./pages/Cart")) },
            { path: "/checkout", lazy: page(() => import("./pages/Checkout")) },
            { path: "/payment/:groupId", lazy: page(() => import("./pages/PaymentStatus")) },
            { path: "/orders", lazy: page(() => import("./pages/Orders")) },
            { path: "/orders/:id", lazy: page(() => import("./pages/OrderTracking")) },
            { path: "/profile", lazy: page(() => import("./pages/Profile")) },
            { path: "/help", lazy: page(() => import("./pages/Help")) },
            { path: "*", element: <Navigate to="/" replace /> },
          ],
        }],
      },
    ],
  },
]);
