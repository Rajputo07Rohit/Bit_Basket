import { createBrowserRouter, Navigate, Outlet, useLocation, useOutletContext } from "react-router-dom";
import type { ComponentType } from "react";
import { AdminLayout } from "./layouts/AdminLayout";
import { RouteError } from "./layouts/RouteError";
import { useStaffAuth } from "./features/auth/staffStore";
import { canAccess, homeFor } from "./nav";

const page = (load: () => Promise<{ default: ComponentType }>) => () => load().then(m => ({ Component: m.default }));

/** Staff only; each route also checks the role against the sidebar config. */
function RequireStaff() {
  const staff = useStaffAuth(s => s.staff);
  const { pathname } = useLocation();
  const context = useOutletContext(); // the layout's { date }, passed on to the pages
  if (!staff) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (!canAccess(staff.role, pathname)) return <Navigate to={homeFor(staff.role)} replace />;
  return <Outlet context={context} />;
}

function GuestOnly() {
  const staff = useStaffAuth(s => s.staff);
  return staff ? <Navigate to={homeFor(staff.role)} replace /> : <Outlet />;
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { element: <GuestOnly />, children: [{ path: "/login", lazy: page(() => import("./pages/Login")) }] },
      {
        element: <AdminLayout />,
        children: [{
          element: <RequireStaff />,
          children: [
            { path: "/", lazy: page(() => import("./pages/Dashboard")) },
            { path: "/orders", lazy: page(() => import("./pages/LiveOrders")) },
            { path: "/orders/:id", lazy: page(() => import("./pages/OrderDetail")) },
            { path: "/products", lazy: page(() => import("./pages/Products")) },
            { path: "/products/new", lazy: page(() => import("./pages/ProductForm")) },
            { path: "/products/:id", lazy: page(() => import("./pages/ProductForm")) },
            { path: "/inventory", lazy: page(() => import("./pages/Inventory")) },
            { path: "/print-jobs", lazy: page(() => import("./pages/PrintJobs")) },
            { path: "/departments", lazy: page(() => import("./pages/Departments")) },
            { path: "/students", lazy: page(() => import("./pages/Students")) },
            { path: "/payments", lazy: page(() => import("./pages/Payments")) },
            { path: "/delivery", lazy: page(() => import("./pages/Delivery")) },
            { path: "/reports", lazy: page(() => import("./pages/Reports")) },
            { path: "/feedback", lazy: page(() => import("./pages/Feedback")) },
            { path: "/staff", lazy: page(() => import("./pages/Staff")) },
            { path: "/storage", lazy: page(() => import("./pages/Storage")) },
            { path: "/settings", lazy: page(() => import("./pages/Settings")) },
            { path: "/audit", lazy: page(() => import("./pages/AuditLog")) },
            { path: "*", element: <Navigate to="/" replace /> },
          ],
        }],
      },
    ],
  },
], { basename: "/admin" });
