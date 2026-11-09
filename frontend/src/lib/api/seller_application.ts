import { api } from "./client";
import type { SellerApplication } from "@/lib/types";

export const sellerApplicationApi = {
  submit: (data: {
    store_name: string;
    business_name?: string | null;
    contact_email: string;
    contact_phone?: string | null;
    address?: string | null;
  }) => api.post<SellerApplication>("/api/seller-applications", data),

  getMy: () => api.get<SellerApplication>("/api/seller-applications"),

  getMyHistory: () => api.get<SellerApplication>("/api/seller-applications/history"),
};
