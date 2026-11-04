import { api } from "./client";
import { mapOrder } from "./orders";
import { mapProduct } from "./products";
import type { AdminStats, Coupon, Order, Product, Review, User } from "@/lib/types";

type AdminStatsRaw = Record<string, unknown>;

export function mapAdminStats(s: AdminStatsRaw): AdminStats {
  return {
    ...(s as unknown as AdminStats),
    revenue:
      typeof s.revenue === "string" || typeof s.revenue === "number" ? String(s.revenue) : "0",
    recent_orders: Array.isArray(s.recent_orders)
      ? (s.recent_orders as unknown[]).map((o) => mapOrder(o as unknown as Record<string, unknown>))
      : [],
  };
}

export const adminApi = {
  stats: () =>
    api
      .get<AdminStats>("/api/admin/stats")
      .then((s) => mapAdminStats(s as unknown as AdminStatsRaw)),
  dashboard: () =>
    api
      .get<AdminStats>("/api/admin/stats")
      .then((s) => mapAdminStats(s as unknown as AdminStatsRaw)),
  users: () => api.get<User[]>("/api/admin/users"),
  toggleUser: (id: string) => api.put<User>(`/api/admin/users/${id}/toggle`, {}),
  orders: () =>
    api
      .get<Order[]>("/api/admin/orders")
      .then((items) => items.map((item) => mapOrder(item as unknown as Record<string, unknown>))),
  updateOrderStatus: (id: string, status: Order["order_status"], reason?: string) =>
    api
      .put<Order>(`/api/admin/orders/${id}/status`, { status, reason })
      .then((o) => mapOrder(o as unknown as Record<string, unknown>)),
  products: () => api.get<Product[]>("/api/admin/products").then((items) => items.map(mapProduct)),
  toggleProduct: (id: string) =>
    api.put<Product>(`/api/admin/products/${id}/toggle`, {}).then(mapProduct),
  coupons: () => api.get<Coupon[]>("/api/admin/coupons"),
  createCoupon: (
    data: Partial<Coupon> & {
      code: string;
      discount_type: "percent" | "fixed";
      discount_value: number;
    },
  ) => api.post<Coupon>("/api/admin/coupons", data),
  reviews: (status?: string) =>
    api.get<Review[]>(`/api/admin/reviews${status ? `?status=${status}` : ""}`),
  moderateReview: (id: string, action: "approve" | "reject") =>
    api.post<Review>(`/api/admin/reviews/${id}/moderate`, { action }),
};
