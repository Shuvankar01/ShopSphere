import { api } from "./client";
import { mapProduct, type ProductRaw } from "./products";
import type { Cart, Wishlist } from "@/lib/types";

export const wishlistApi = {
  get: () =>
    api.get<Wishlist>("/api/wishlist").then((w) => ({
      ...w,
      items: (w.items ?? []).map((i) => {
        const raw = i as unknown as Record<string, unknown>;
        return {
          ...(raw as Record<string, unknown>),
          product: mapProduct(raw.product as unknown as ProductRaw),
        } as unknown as Wishlist["items"][number];
      }),
    })),
  add: (productId: string) => api.post<Wishlist>(`/api/wishlist/add`, { product_id: productId }),
  remove: (productId: string) => api.del<Wishlist>(`/api/wishlist/remove/${productId}`),
  moveToCart: (productId: string, quantity: number) =>
    api.post<Cart>(`/api/wishlist/move-to-cart`, { product_id: productId, quantity }),
};
