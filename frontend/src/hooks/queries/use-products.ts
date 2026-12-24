"use client";

import { useQuery } from "@tanstack/react-query";
import { getProducts, productKeys } from "@/services/products/product.service";

export function useProducts(search: string = "", limit?: number, branchId?: string, enabled = true) {
  return useQuery({
    queryKey: productKeys.list(search, limit, branchId),
    queryFn: () => getProducts(search, limit, branchId),
    enabled,
  });
}
