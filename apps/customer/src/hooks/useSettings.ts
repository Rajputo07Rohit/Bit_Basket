import { useQuery } from "@tanstack/react-query";
import { api } from "@bit/shared";

/** Store-wide rules (COD limit, minimum order, announcement). Refreshed every few minutes. */
export const useSettings = () =>
  useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings(), staleTime: 2 * 60_000, refetchInterval: 5 * 60_000 });
