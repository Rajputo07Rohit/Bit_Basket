import type { Staff } from "../types";

// Demo staff. Everyone logs in with email and password (DEMO_PASSWORD in the demo build).
export const staff: Staff[] = [
  { id: "s1", name: "Super Admin", email: "admin@bitbasket.in", role: "super_admin", departmentIds: ["d1", "d2", "d3", "d4"], phone: "9000000001", isActive: true },
  { id: "s2", name: "Neha Verma", email: "neha@bitbasket.in", role: "manager", departmentIds: ["d1", "d2", "d3", "d4"], phone: "9000000002", isActive: true },
  { id: "s3", name: "Ravi Kumar", email: "ravi@bitbasket.in", role: "dept_staff", departmentIds: ["d1"], phone: "9000000003", isActive: true },
  { id: "s4", name: "Pooja Singh", email: "pooja@bitbasket.in", role: "dept_staff", departmentIds: ["d2", "d3"], phone: "9000000004", isActive: true },
  { id: "s5", name: "Sunil Oraon", email: "sunil@bitbasket.in", role: "delivery", departmentIds: [], phone: "9000000005", isActive: true },
  { id: "s6", name: "Manoj Mahto", email: "manoj@bitbasket.in", role: "delivery", departmentIds: [], phone: "9000000006", isActive: true },
];
