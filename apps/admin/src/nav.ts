import {
  LayoutDashboard, ClipboardList, Package, Boxes, Printer, Store, GraduationCap,
  CreditCard, Bike, BarChart3, UserCog, Settings, ScrollText, HardDrive, MessageSquareHeart, type LucideIcon,
} from "lucide-react";
import type { StaffRole } from "@bit/shared";

export interface NavItem { to: string; label: string; icon: LucideIcon; roles: StaffRole[] }

const ALL: StaffRole[] = ["super_admin", "manager", "dept_staff", "delivery"];
const MGMT: StaffRole[] = ["super_admin", "manager"];
const OPS: StaffRole[] = ["super_admin", "manager", "dept_staff"];

/** Sidebar items and which roles may open them. RequireStaff uses the same list to guard routes. */
export const NAV: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: MGMT },
  { to: "/orders", label: "Live orders", icon: ClipboardList, roles: OPS },
  { to: "/products", label: "Products", icon: Package, roles: OPS },
  { to: "/inventory", label: "Inventory", icon: Boxes, roles: OPS },
  { to: "/print-jobs", label: "Print jobs", icon: Printer, roles: OPS },
  { to: "/departments", label: "Departments", icon: Store, roles: MGMT },
  { to: "/students", label: "Students", icon: GraduationCap, roles: MGMT },
  { to: "/payments", label: "Payments", icon: CreditCard, roles: MGMT },
  { to: "/delivery", label: "Delivery", icon: Bike, roles: ALL },
  { to: "/reports", label: "Reports", icon: BarChart3, roles: MGMT },
  { to: "/feedback", label: "Feedback", icon: MessageSquareHeart, roles: MGMT },
  { to: "/staff", label: "Staff", icon: UserCog, roles: ["super_admin"] },
  { to: "/storage", label: "Storage", icon: HardDrive, roles: MGMT },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["super_admin"] },
  { to: "/audit", label: "Audit log", icon: ScrollText, roles: ["super_admin"] },
];

export const canAccess = (role: StaffRole, path: string) => {
  const item = [...NAV].sort((a, b) => b.to.length - a.to.length)
    .find(n => n.to === "/" ? path === "/" : path === n.to || path.startsWith(n.to + "/"));
  return item ? item.roles.includes(role) : true;
};

/** First page a role can open, used after login and when a route is blocked. */
export const homeFor = (role: StaffRole) => NAV.find(n => n.roles.includes(role))?.to ?? "/";
