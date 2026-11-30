import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@bit/shared";
import { useStaffAuth } from "./features/auth/staffStore";

export const useDepartments = () => useQuery({ queryKey: ["departments"], queryFn: () => api.getDepartments(), staleTime: 60_000 });

/** id → Department lookup. */
export function useDeptMap() {
  const q = useDepartments();
  return useMemo(() => new Map((q.data ?? []).map(d => [d.id, d])), [q.data]);
}

/** Delivery staff can't list staff (server returns 403), so the query is skipped for them. */
export const useStaffList = () => {
  const role = useStaffAuth(s => s.staff?.role);
  return useQuery({ queryKey: ["staff"], queryFn: () => api.getStaff(), enabled: !!role && role !== "delivery" });
};

export const useMe = () => useStaffAuth(s => s.staff)!;

/** Department staff only work with their own departments. */
export function useMyDeptFilter() {
  const me = useMe();
  return (deptId: string) => me.role !== "dept_staff" || me.departmentIds.includes(deptId);
}

/** The date chosen in the top bar (YYYY-MM-DD). */
export const useAdminDate = () => useOutletContext<{ date: string }>().date;

/** Mutation that toasts the error, toasts `success` and refreshes the given queries. */
export function useAction<V, R>(fn: (v: V) => Promise<R>, { invalidate = [], success, onSuccess }: {
  invalidate?: QueryKey[]; success?: string | ((r: R, v: V) => string); onSuccess?: (r: R, v: V) => void;
} = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      invalidate.forEach(queryKey => qc.invalidateQueries({ queryKey }));
      if (success) toast.success(typeof success === "function" ? success(r, v) : success);
      onSuccess?.(r, v);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
