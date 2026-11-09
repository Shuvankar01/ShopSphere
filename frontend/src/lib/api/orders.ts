import { api } from "./client";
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
    shipping_method?: string;
    payment_method?: string;
  }) => api.post<Order>("/api/orders/create", data).then((o) => mapOrder(o as unknown as OrderRaw)),
  quote: (shipping_method?: string) =>
    api
      .post<CheckoutQuote>("/api/orders/quote", { shipping_method: shipping_method || "standard" })
      .then((q) => ({
        ...q,
        subtotal: num(q.subtotal) ?? 0,
        discount_amount: num(q.discount_amount) ?? 0,
        tax_amount: num(q.tax_amount) ?? 0,
        shipping_cost: num(q.shipping_cost) ?? 0,
        total_amount: num(q.total_amount) ?? 0,
      })),
  list: () =>
    api
      .get<Order[]>("/api/orders")
      .then((items) => items.map((item) => mapOrder(item as unknown as OrderRaw))),
  get: (id: string) =>
    api.get<Order>(`/api/orders/${id}`).then((o) => mapOrder(o as unknown as OrderRaw)),
  updateStatus: (id: string, status: Order["order_status"], reason?: string) =>
    api
      .put<Order>(`/api/orders/${id}/status`, { status, reason })
      .then((o) => mapOrder(o as unknown as OrderRaw)),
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
  updateStatus: (id: string, status: Order["order_status"], reason?: string) =>
    api
      .put<SellerOrder>(`/api/seller/orders/${id}/status`, { status, reason })
      .then((o) => mapSellerOrder(o as unknown as OrderRaw)),
};
