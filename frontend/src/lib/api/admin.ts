import { api, BASE_URL } from "./client";
import { tokenStore } from "@/lib/auth/tokenStore";
import { mapOrder } from "./orders";
import { mapProduct } from "./products";
import type {
  AdminAnalytics,
  AdminStats,
  AnalyticsAccountKpis,
  AnalyticsCatalogKpis,
  AnalyticsCategorySales,
  AnalyticsDefinitions,
  AnalyticsGranularity,
  AnalyticsMoneyKpis,
  AnalyticsOrderKpis,
  AnalyticsOrderTrendPoint,
  AnalyticsRegistrationTrendPoint,
  AnalyticsStatusSlice,
  AnalyticsTopProduct,
  AnalyticsTopSeller,
  AuditLog,
  Coupon,
  Order,
  PaginatedOrders,
  PaginatedProducts,
  Product,
  PaginatedUsers,
  PaginatedSellerApplications,
  Review,
  Refund,
  SellerApplication,
  User,
  UserDetail,
  UserStatusChange,
  UserRoleChange,
} from "@/lib/types";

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

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const asString = (value: unknown, fallback = ""): string =>
  value === null || value === undefined ? fallback : String(value);

function mapDefinitions(value: unknown): AnalyticsDefinitions {
  const d = asRecord(value);
  return {
    gmv: asString(d.gmv),
    gross_order_value: asString(d.gross_order_value),
    discounts: asString(d.discounts),
    refunds: asString(d.refunds),
    completed_revenue: asString(d.completed_revenue),
    net_completed_sales: asString(d.net_completed_sales),
    low_stock: asString(d.low_stock),
  };
}

function mapAccounts(value: unknown): AnalyticsAccountKpis {
  const a = asRecord(value);
  return {
    total_users: asNumber(a.total_users),
    customers: asNumber(a.customers),
    sellers: asNumber(a.sellers),
    active_sellers: asNumber(a.active_sellers),
    admins: asNumber(a.admins),
    deactivated_accounts: asNumber(a.deactivated_accounts),
    deactivated_customers: asNumber(a.deactivated_customers),
    deactivated_sellers: asNumber(a.deactivated_sellers),
    new_customers: asNumber(a.new_customers),
    new_sellers: asNumber(a.new_sellers),
  };
}

function mapCatalog(value: unknown): AnalyticsCatalogKpis {
  const c = asRecord(value);
  return {
    total_products: asNumber(c.total_products),
    active_products: asNumber(c.active_products),
    disabled_products: asNumber(c.disabled_products),
    low_stock_products: asNumber(c.low_stock_products),
    out_of_stock_products: asNumber(c.out_of_stock_products),
  };
}

function mapOrderKpis(value: unknown): AnalyticsOrderKpis {
  const o = asRecord(value);
  return {
    total: asNumber(o.total),
    pending: asNumber(o.pending),
    confirmed: asNumber(o.confirmed),
    processing: asNumber(o.processing),
    packed: asNumber(o.packed),
    shipped: asNumber(o.shipped),
    out_for_delivery: asNumber(o.out_for_delivery),
    delivered: asNumber(o.delivered),
    cancelled: asNumber(o.cancelled),
    returned: asNumber(o.returned),
    refunded: asNumber(o.refunded),
    return_requests_awaiting_review: asNumber(o.return_requests_awaiting_review),
  };
}

function mapMoney(value: unknown): AnalyticsMoneyKpis {
  const m = asRecord(value);
  return {
    gmv: asNumber(m.gmv),
    gross_order_value: asNumber(m.gross_order_value),
    discounts: asNumber(m.discounts),
    refunds: asNumber(m.refunds),
    completed_revenue: asNumber(m.completed_revenue),
    net_completed_sales: asNumber(m.net_completed_sales),
    average_order_value: asNumber(m.average_order_value),
  };
}

function mapOrderTrend(value: unknown): AnalyticsOrderTrendPoint {
  const p = asRecord(value);
  return {
    period: asString(p.period),
    label: asString(p.label),
    orders: asNumber(p.orders),
    gmv: asNumber(p.gmv),
    gross_order_value: asNumber(p.gross_order_value),
    discounts: asNumber(p.discounts),
    completed_revenue: asNumber(p.completed_revenue),
    refunds: asNumber(p.refunds),
  };
}

function mapStatusSlice(value: unknown): AnalyticsStatusSlice {
  const s = asRecord(value);
  return { status: asString(s.status, "unknown"), count: asNumber(s.count) };
}

function mapCategorySales(value: unknown): AnalyticsCategorySales {
  const c = asRecord(value);
  return {
    category_id: asString(c.category_id),
    category: asString(c.category, "Uncategorised"),
    units: asNumber(c.units),
    orders: asNumber(c.orders),
    revenue: asNumber(c.revenue),
  };
}

function mapTopProduct(value: unknown): AnalyticsTopProduct {
  const p = asRecord(value);
  return {
    product_id: asString(p.product_id),
    product_name: asString(p.product_name, "Unknown product"),
    units: asNumber(p.units),
    revenue: asNumber(p.revenue),
  };
}

function mapTopSeller(value: unknown): AnalyticsTopSeller {
  const s = asRecord(value);
  return {
    seller_id: asString(s.seller_id),
    seller_name: asString(s.seller_name, "Unknown seller"),
    units: asNumber(s.units),
    orders: asNumber(s.orders),
    revenue: asNumber(s.revenue),
  };
}

function mapRegistrationTrend(value: unknown): AnalyticsRegistrationTrendPoint {
  const p = asRecord(value);
  return {
    period: asString(p.period),
    label: asString(p.label),
    customers: asNumber(p.customers),
    sellers: asNumber(p.sellers),
  };
}

export function mapAnalytics(raw: Record<string, unknown>): AdminAnalytics {
  const range = asRecord(raw.range);
  return {
    range: {
      start: asString(range.start),
      end: asString(range.end),
      granularity: (asString(range.granularity, "day") as AnalyticsGranularity) || "day",
      label: asString(range.label),
    },
    definitions: mapDefinitions(raw.definitions),
    accounts: mapAccounts(raw.accounts),
    catalog: mapCatalog(raw.catalog),
    orders: mapOrderKpis(raw.orders),
    money: mapMoney(raw.money),
    order_trends: asArray(raw.order_trends).map(mapOrderTrend),
    status_distribution: asArray(raw.status_distribution).map(mapStatusSlice),
    category_sales: asArray(raw.category_sales).map(mapCategorySales),
    top_products: asArray(raw.top_products).map(mapTopProduct),
    top_sellers: asArray(raw.top_sellers).map(mapTopSeller),
    registration_trends: asArray(raw.registration_trends).map(mapRegistrationTrend),
    recent_orders: asArray(raw.recent_orders).map((o) => mapOrder(o as Record<string, unknown>)),
    has_data: Boolean(raw.has_data),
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
  analytics: (params?: {
    startDate?: string;
    endDate?: string;
    granularity?: AnalyticsGranularity;
  }) =>
    api
      .get<Record<string, unknown>>("/api/admin/analytics", {
        query: {
          start_date: params?.startDate,
          end_date: params?.endDate,
          granularity: params?.granularity,
        },
      })
      .then(mapAnalytics),
  users: () => api.get<User[]>("/api/admin/users"),
  usersFiltered: (params?: {
    q?: string;
    role?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    api.get<PaginatedUsers>("/api/admin/users", {
      query: params as Record<string, string | number | boolean | undefined>,
    }),
  userDetail: (id: string) => api.get<UserDetail>(`/api/admin/users/${id}`),
  changeUserStatus: (
    id: string,
    data: { status: "active" | "suspended" | "deactivated"; reason: string },
  ) => api.put<User>(`/api/admin/users/${id}/status`, data),
  changeUserRole: (id: string, data: { role: "customer" | "seller" | "admin"; reason: string }) =>
    api.put<User>(`/api/admin/users/${id}/role`, data),
  toggleUser: (id: string) => api.put<User>(`/api/admin/users/${id}/toggle`, {}),
  sellers: (params?: { q?: string; status?: string }) =>
    api.get<UserDetail[]>("/api/admin/sellers", {
      query: params as Record<string, string | number | boolean | undefined>,
    }),
  sellerApplications: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get<PaginatedSellerApplications>("/api/admin/seller-applications", {
      query: params as Record<string, string | number | boolean | undefined>,
    }),
  sellerApplicationDetail: (id: string) =>
    api.get<SellerApplication>(`/api/admin/seller-applications/${id}`),
  fetchSellerApplicationDocumentBlob: async (id: string): Promise<Blob> => {
    const token = tokenStore.getAccess();
    const res = await fetch(`${BASE_URL}/api/admin/seller-applications/${id}/document`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error("Could not load verification document");
    }
    return res.blob();
  },
  reviewSellerApplication: (
    id: string,
    data: { action: "approve" | "reject"; admin_reason?: string | null },
  ) => api.post<SellerApplication>(`/api/admin/seller-applications/${id}/review`, data),
  orders: (params?: {
    q?: string;
    order_status?: string;
    payment_status?: string;
    from_date?: string;
    to_date?: string;
    page?: number;
    limit?: number;
  }) =>
    api
      .get<PaginatedOrders>("/api/admin/orders", {
        query: params as Record<string, string | number | boolean | undefined>,
      })
      .then((res) => ({
        ...res,
        items: res.items.map((item) => mapOrder(item as unknown as Record<string, unknown>)),
      })),
  order: (id: string) =>
    api
      .get<Order>(`/api/admin/orders/${id}`)
      .then((o) => mapOrder(o as unknown as Record<string, unknown>)),
  updateOrderStatus: (id: string, status: Order["order_status"], reason?: string) =>
    api
      .put<Order>(`/api/admin/orders/${id}/status`, { status, reason })
      .then((o) => mapOrder(o as unknown as Record<string, unknown>)),
  products: (params?: { q?: string; page?: number; page_size?: number }) =>
    api
      .get<PaginatedProducts>("/api/admin/products", {
        query: params as Record<string, string | number | boolean | undefined>,
      })
      .then((res) => ({
        ...res,
        items: res.items.map((item) => mapProduct(item as unknown as Record<string, unknown>)),
      })),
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
  moderateReview: (id: string, action: "approve" | "reject", reason?: string | null) =>
    api.post<Review>(`/api/admin/reviews/${id}/moderate`, { action, reason }),
  refunds: (order_id?: string) =>
    api.get<Refund[]>(`/api/admin/refunds${order_id ? `?order_id=${order_id}` : ""}`),
  auditLogs: (limit = 200) => api.get<AuditLog[]>(`/api/admin/audit-logs?limit=${limit}`),
};
