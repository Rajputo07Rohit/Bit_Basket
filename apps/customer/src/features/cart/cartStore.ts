import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CartLine, Department } from "@bit/shared";
import { groupBy } from "@bit/shared";

export type Line = CartLine;

interface CartState {
  lines: Line[];
  add: (p: Omit<Line, "qty">) => void;
  dec: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const useCart = create<CartState>()(persist((set) => ({
  lines: [],
  add: (p) => set(s => {
    const found = s.lines.find(l => l.productId === p.productId);
    return {
      lines: found
        ? s.lines.map(l => l.productId === p.productId ? { ...l, qty: l.qty + 1 } : l)
        : [...s.lines, { ...p, qty: 1 }],
    };
  }),
  dec: (id) => set(s => ({
    lines: s.lines
      .map(l => l.productId === id ? { ...l, qty: l.qty - 1 } : l)
      .filter(l => l.qty > 0),
  })),
  remove: (id) => set(s => ({ lines: s.lines.filter(l => l.productId !== id) })),
  clear: () => set({ lines: [] }),
}), { name: "bitbasket-cart" }));

export const cartTotals = (lines: Line[], depts?: Record<string, Department>) => {
  const byDept = groupBy(lines, l => l.deptId);
  const subtotal = lines.reduce((t, l) => t + l.price * l.qty, 0);
  const deptIds = Object.keys(byDept);
  const deliveryFee = depts ? deptIds.reduce((t, id) => t + (depts[id]?.deliveryFee ?? 0), 0) : 0;
  return {
    byDept, deptIds, subtotal, deliveryFee, total: subtotal + deliveryFee,
    count: lines.reduce((t, l) => t + l.qty, 0),
    /** MRP savings need product data, so the cart page passes them in separately. */
  };
};

/** Quantity of one product in the cart (0 if absent). */
export const useQty = (productId: string) =>
  useCart(s => s.lines.find(l => l.productId === productId)?.qty ?? 0);
