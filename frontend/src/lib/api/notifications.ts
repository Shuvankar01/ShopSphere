import { api } from "./client";
import type { AppNotification } from "@/lib/types";

export const notificationsApi = {
  list: () => api.get<AppNotification[]>("/api/notifications"),
  unreadCount: () => api.get<{ count: number }>("/api/notifications/unread-count"),
  markRead: (id: string) => api.post<AppNotification>(`/api/notifications/${id}/read`, {}),
  markAllRead: () => api.post<{ updated: number }>("/api/notifications/mark-all-read", {}),
};
