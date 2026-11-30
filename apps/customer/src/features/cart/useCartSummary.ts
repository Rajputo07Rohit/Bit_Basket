import { useMemo } from "react";
import { useDeptMap } from "../../hooks/useDepartments";
import { useProducts } from "../../hooks/useProducts";
import { cartTotals, useCart } from "./cartStore";
import { lineIssue } from "./CartGroup";

/** Cart totals checked against live products and departments. Shared by Cart and Checkout. */
export function useCartSummary() {
  const lines = useCart(s => s.lines);
  const depts = useDeptMap();
  const products = useProducts();
  const productMap = useMemo(() => Object.fromEntries((products.data ?? []).map(p => [p.id, p])), [products.data]);
  const totals = cartTotals(lines, depts.map);
  const savings = lines.reduce((t, l) => {
    const p = productMap[l.productId];
    return t + (p && p.mrp > l.price ? (p.mrp - l.price) * l.qty : 0);
  }, 0);
  const issues = lines.map(l => lineIssue(l, productMap[l.productId], depts.map[l.deptId])).filter(Boolean);
  const loading = depts.isPending || products.isPending;
  return {
    lines, depts, products, productMap, ...totals, savings, loading,
    blocked: !loading && issues.some(i => i!.blocking),
  };
}
