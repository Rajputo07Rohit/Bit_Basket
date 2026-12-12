import { useQuery } from "@tanstack/react-query";
import { api, DEFAULT_ETA_MINUTES, type Settings } from "@bit/shared";

/** Store-wide rules (COD limit, minimum order, announcement, open/rush/closed). Refreshed every minute. */
export const useSettings = () =>
  useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings(), staleTime: 15_000, refetchInterval: 60_000, refetchOnWindowFocus: true });

/** Delivery time to promise students, including the rush-mode extra minutes. */
export const storeEta = (s?: Settings) =>
  (s?.etaMinutes ?? DEFAULT_ETA_MINUTES) + (s?.storeMode === "rush" ? s.rushExtraMinutes ?? 0 : 0);
