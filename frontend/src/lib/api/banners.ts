import { api } from "./client";

export interface Banner {
  id: string;
  title: string;
  image_url: string | null;
  link_url: string | null;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string | null;
  is_currently_active: boolean;
}

export interface BannerInput {
  title: string;
  image_url?: string | null;
  link_url?: string | null;
  is_active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
}

export const bannersApi = {
  list: (activeOnly: boolean = false) =>
    api.get<Banner[]>(`/api/banners?active_only=${activeOnly}`),
  get: (id: string) => api.get<Banner>(`/api/banners/${id}`),
  create: (data: BannerInput) => api.post<Banner>("/api/banners", data),
  update: (id: string, data: Partial<BannerInput>) => api.put<Banner>(`/api/banners/${id}`, data),
  remove: (id: string) => api.del<void>(`/api/banners/${id}`),
};
