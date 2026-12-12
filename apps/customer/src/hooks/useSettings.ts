import { useQuery } from "@tanstack/react-query";
import { api } from "@bit/shared";

/** Store-wide rules (COD limit, minimum order, announcement). Refreshed every few minutes. */
export const useSettings = () =>
  useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings(), staleTime: 30_000, refetchInterval: 2 * 60_000 });
