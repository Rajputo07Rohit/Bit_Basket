import { useQuery } from "@tanstack/react-query";
import { api, STORE_99_MAX_PRICE } from "@bit/shared";

export const useProducts = (dept?: string, q?: string) =>
  useQuery({
    queryKey: ["products", dept, q],
    queryFn: () => api.getProducts({ dept, q }),
    staleTime: 60_000,
  });

export const useProduct = (slug: string) =>
  useQuery({ queryKey: ["product", slug], queryFn: () => api.getProduct(slug), staleTime: 60_000 });

/** Everything at ₹99 or less, physical goods only. */
export const useStore99 = () =>
  useQuery({
    queryKey: ["products", "store-99"],
    queryFn: () => api.getProducts({ maxPrice: STORE_99_MAX_PRICE, goodsOnly: true }),
    staleTime: 60_000,
  });
