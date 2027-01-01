import { api, BASE_URL } from "./client";
import { tokenStore } from "@/lib/auth/tokenStore";
import type { AuthResponse, SellerApplication } from "@/lib/types";

export interface SellerApplicationOnboardResponse extends AuthResponse {
  application: SellerApplication;
}

export const sellerApplicationApi = {
  onboard: (formData: FormData) =>
    api.post<SellerApplicationOnboardResponse>("/api/seller-applications/onboard", formData, {
      auth: false,
    }),

  submit: (data: {
    store_name: string;
    business_name?: string | null;
    contact_email: string;
    contact_phone?: string | null;
    address?: string | null;
    tax_identifier?: string | null;
    document_url?: string | null;
  }) => api.post<SellerApplication>("/api/seller-applications", data),

  getMy: () => api.get<SellerApplication>("/api/seller-applications"),

  getMyHistory: () => api.get<SellerApplication>("/api/seller-applications/history"),

  uploadDocument: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append("file", file);
    const res = await api.post<{ document_url: string; has_document: boolean }>(
      "/api/seller-applications/documents",
      form,
    );
    return res.document_url;
  },

  fetchDocumentBlob: async (appId: string): Promise<Blob> => {
    const token = tokenStore.getAccess();
    const res = await fetch(`${BASE_URL}/api/seller-applications/${appId}/document`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error("Could not load verification document");
    }
    return res.blob();
  },
};
