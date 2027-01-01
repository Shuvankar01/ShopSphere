import { api } from "./client";
import type { SellerPickupAddress, SellerPickupAddressInput } from "@/lib/types";

export const sellerPickupAddressesApi = {
  list: () => api.get<SellerPickupAddress[]>("/api/seller/pickup-addresses"),
  create: (data: SellerPickupAddressInput) =>
    api.post<SellerPickupAddress>("/api/seller/pickup-addresses", data),
  update: (id: string, data: Partial<SellerPickupAddressInput>) =>
    api.put<SellerPickupAddress>(`/api/seller/pickup-addresses/${id}`, data),
  setDefault: (id: string) =>
    api.put<SellerPickupAddress>(`/api/seller/pickup-addresses/${id}/default`, {}),
  remove: (id: string) => api.del<void>(`/api/seller/pickup-addresses/${id}`),
};
