import { api, BASE_URL } from "./client";
import { tokenStore } from "@/lib/auth/tokenStore";
import { num } from "./normalize";
import type { CheckoutQuote, Order, OrderItem, SellerOrder, SellerOrderItem } from "@/lib/types";

type OrderRaw = Record<string, unknown>;
type OrderItemRaw = Record<string, unknown>;

export function mapOrder(o: OrderRaw): Order {
  const items = Array.isArray(o.items)
    ? (o.items as OrderItemRaw[]).map((i) => {
        const mapped = { ...(i as unknown as OrderItem) };
        mapped.price = num(i.price) ?? 0;
        return mapped;
      })
    : [];
  return {
    ...(o as unknown as Order),
    items,
    subtotal: num(o.subtotal) ?? num(o.total_amount) ?? 0,
    discount_amount: num(o.discount_amount) ?? 0,
    tax_amount: num(o.tax_amount) ?? 0,
    shipping_cost: num(o.shipping_cost) ?? 0,
    total_amount: num(o.total_amount) ?? 0,
    tracking_number: (o.tracking_number as string | null | undefined) ?? null,
  };
}

export function mapSellerOrder(o: OrderRaw): SellerOrder {
  const items = Array.isArray(o.items)
    ? (o.items as SellerOrderItem[]).map((i) => ({ ...i, price: num(i.price) ?? 0 }))
    : [];
  return {
    ...(o as unknown as SellerOrder),
    items,
    seller_subtotal: num(o.seller_subtotal) ?? 0,
  };
}

export const ordersApi = {
  create: (data: {
    shipping_address?: string;
    shipping_address_id?: string;
    recipient_name?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
    shipping_method?: string;
    payment_method?: string;
    expected_total?: number;
    quote_id?: string;
  }) => api.post<Order>("/api/orders/create", data).then((o) => mapOrder(o as unknown as OrderRaw)),
  quote: (
    params?:
      | {
          shipping_method?: string;
          shipping_address_id?: string;
          shipping_address?: string;
          postal_code?: string;
          country?: string;
          city?: string;
          state?: string;
          line1?: string;
          line2?: string;
          recipient_name?: string;
        }
      | string,
  ) => {
    const payload =
      typeof params === "string"
        ? { shipping_method: params || "standard" }
        : {
            shipping_method: params?.shipping_method || "standard",
            shipping_address_id: params?.shipping_address_id,
            shipping_address: params?.shipping_address,
            postal_code: params?.postal_code,
            country: params?.country,
            city: params?.city,
            state: params?.state,
            line1: params?.line1,
            line2: params?.line2,
            recipient_name: params?.recipient_name,
          };
    return api.post<CheckoutQuote>("/api/orders/quote", payload).then((q) => ({
      ...q,
      subtotal: num(q.subtotal) ?? 0,
      discount_amount: num(q.discount_amount) ?? 0,
      tax_amount: num(q.tax_amount) ?? 0,
      shipping_cost: num(q.shipping_cost) ?? 0,
      total_amount: num(q.total_amount) ?? 0,
    }));
  },
  list: () =>
    api
      .get<Order[]>("/api/orders")
      .then((items) => items.map((item) => mapOrder(item as unknown as OrderRaw))),
  get: (id: string) =>
    api.get<Order>(`/api/orders/${id}`).then((o) => mapOrder(o as unknown as OrderRaw)),
  updateStatus: (
    id: string,
    status: Order["order_status"],
    reason?: string,
    tracking_number?: string,
  ) =>
    api
      .put<Order>(`/api/orders/${id}/status`, { status, reason, tracking_number })
      .then((o) => mapOrder(o as unknown as OrderRaw)),
  downloadReceiptPdf: async (orderId: string): Promise<{ blob: Blob; filename: string }> => {
    const token = tokenStore.getAccess();
    const res = await fetch(`${BASE_URL}/api/orders/${orderId}/invoice.pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let message = "Could not download receipt PDF";
      try {
        const err = await res.json();
        if (typeof err?.detail === "string") message = err.detail;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(message);
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/pdf")) {
      throw new Error("Server did not return a valid PDF document");
    }
    const disposition = res.headers.get("content-disposition") || "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match?.[1] || `shopsphere_receipt_${orderId.slice(0, 8).toUpperCase()}.pdf`;
    const blob = await res.blob();
    return { blob, filename };
  },
  cancel: (id: string, reason?: string, explanation?: string) =>
    api
      .post<Order>(`/api/orders/${id}/cancel`, reason ? { reason, explanation } : {})
      .then((o) => mapOrder(o as unknown as OrderRaw)),
};

export const sellerOrdersApi = {
  list: () =>
    api
      .get<SellerOrder[]>("/api/seller/orders")
      .then((items) => items.map((item) => mapSellerOrder(item as unknown as OrderRaw))),
  get: (id: string) =>
    api
      .get<SellerOrder>(`/api/seller/orders/${id}`)
      .then((o) => mapSellerOrder(o as unknown as OrderRaw)),
  updateStatus: (
    id: string,
    status: Order["order_status"],
    reason?: string,
    tracking_number?: string,
    pickup_address_id?: string,
  ) =>
    api
      .put<SellerOrder>(`/api/seller/orders/${id}/status`, {
        status,
        reason,
        tracking_number,
        pickup_address_id: pickup_address_id || undefined,
      })
      .then((o) => mapSellerOrder(o as unknown as OrderRaw)),
  analytics: (params?: { start_date?: string; end_date?: string }) =>
    api.get<Record<string, unknown>>("/api/seller/analytics", {
      query: params as Record<string, string | number | boolean | undefined>,
    }),
  returns: () => api.get<Record<string, unknown>[]>("/api/seller/returns"),
  settlements: () => api.get<Record<string, unknown>>("/api/seller/settlements"),
};
