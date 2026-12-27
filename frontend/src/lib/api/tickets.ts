import { api } from "./client";
import type { SupportTicket, TicketMessage } from "@/lib/types";

export interface CreateTicketPayload {
  subject: string;
  category: string;
  initial_message: string;
  order_id?: string;
  priority?: string;
  attachment_url?: string;
}

export const ticketsApi = {
  create: (data: CreateTicketPayload) => api.post<SupportTicket>("/api/support/tickets", data),
  listMine: () => api.get<SupportTicket[]>("/api/support/tickets"),
  get: (id: string) => api.get<SupportTicket>(`/api/support/tickets/${id}`),
  reply: (id: string, message: string, attachment_url?: string) =>
    api.post<TicketMessage>(`/api/support/tickets/${id}/messages`, {
      message,
      attachment_url: attachment_url || undefined,
    }),
  updateStatus: (id: string, status: string) =>
    api.patch<SupportTicket>(`/api/support/tickets/${id}/status`, { status }),
  uploadAttachment: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append("file", file);
    const res = await api.post<{ url: string }>("/api/support/attachments", form);
    return res.url;
  },
  adminList: (params?: {
    status?: string;
    category?: string;
    page?: number;
    page_size?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.category) sp.set("category", params.category);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.page_size) sp.set("page_size", String(params.page_size));
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return api.get<{ items: SupportTicket[]; total: number; page: number; page_size: number }>(
      `/api/support/admin/tickets${qs}`,
    );
  },
};
