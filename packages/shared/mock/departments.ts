import type { Department } from "../types";

export const departments: Department[] = [
  { id: "d1", slug: "print", name: "Print", icon: "Printer", isOpen: true, opensAt: "09:00", closesAt: "21:00", etaMinutes: 30, deliveryFee: 1000 },
  { id: "d2", slug: "stationery", name: "Stationery", icon: "PenTool", isOpen: true, opensAt: "09:00", closesAt: "21:00", etaMinutes: 20, deliveryFee: 1000 },
  { id: "d3", slug: "hostel", name: "Hostel Essentials", icon: "Home", isOpen: true, opensAt: "08:00", closesAt: "23:00", etaMinutes: 20, deliveryFee: 1000 },
  // Closed on purpose so the "closed department" UI gets built.
  { id: "d4", slug: "food", name: "Food", icon: "UtensilsCrossed", isOpen: false, opensAt: "12:00", closesAt: "23:30", etaMinutes: 25, deliveryFee: 1000 },
];
