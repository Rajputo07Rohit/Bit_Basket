import { useQuery } from "@tanstack/react-query";
import { api } from "@bit/shared";

export const useProducts = (dept?: string, q?: string) =>
  useQuery({
    queryKey: ["products", dept, q],
    queryFn: () => api.getProducts({ dept, q }),
    staleTime: 60_000,
  });

export const useProduct = (slug: string) =>
  useQuery({ queryKey: ["product", slug], queryFn: () => api.getProduct(slug), staleTime: 60_000 });
