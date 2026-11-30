import { useQuery } from "@tanstack/react-query";
import { api } from "@bit/shared";

export const useDepartments = () =>
  useQuery({ queryKey: ["departments"], queryFn: () => api.getDepartments(), staleTime: 5 * 60_000 });

/** Departments keyed by id, handy for ETA and open/closed lookups. */
export const useDeptMap = () => {
  const q = useDepartments();
  return { ...q, map: Object.fromEntries((q.data ?? []).map(d => [d.id, d])) };
};
