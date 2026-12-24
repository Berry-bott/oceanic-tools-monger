"use client";

import { useQuery } from "@tanstack/react-query";
import { getPurchasingOverview, purchasingKeys } from "@/services/purchasing/purchasing.service";

export function usePurchasingOverview<Supplier, Purchase>(branchId: string, enabled: boolean) {
  return useQuery({
    queryKey: purchasingKeys.overview(branchId),
    queryFn: () => getPurchasingOverview<Supplier, Purchase>(branchId),
    enabled,
  });
}
