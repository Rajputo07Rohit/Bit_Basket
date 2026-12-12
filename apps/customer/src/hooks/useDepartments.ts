import { useQuery } from "@tanstack/react-query";
import { api } from "@bit/shared";

export const useDepartments = () =>
  // Delivery fees and open/closed come from here, so admin changes should show up quickly.
  useQuery({ queryKey: ["departments"], queryFn: () => api.getDepartments(), staleTime: 15_000, refetchInterval: 60_000, refetchOnWindowFocus: true });

/** Departments keyed by id, handy for ETA and open/closed lookups. */
export const useDeptMap = () => {
  const q = useDepartments();
  return { ...q, map: Object.fromEntries((q.data ?? []).map(d => [d.id, d])) };
};
