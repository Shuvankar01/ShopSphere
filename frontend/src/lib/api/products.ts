import { api } from "./client";
import { num, numOrNull } from "./normalize";
import type {
  Brand,
  Category,
  Paginated,
  Product,
  ProductImage,
  ProductVariant,
  Review,
} from "@/lib/types";

export interface ProductQuery {
  q?: string;
  category?: string;
  brand_id?: string;
  min?: number;
  max?: number;
  min_rating?: number;
  in_stock?: boolean;
  has_discount?: boolean;
  sort?: "newest" | "price_asc" | "price_desc" | "rating";
  seller_id?: string;
  page?: number;
  limit?: number;
  include_inactive?: boolean;
}

export type ProductRaw = Record<string, unknown>;
type ProductVariantRaw = Record<string, unknown>;
type ReviewRaw = Record<string, unknown>;

export function mapProduct(p: ProductRaw | Product): Product {
  const raw = p as ProductRaw;
  const variants = Array.isArray(raw.variants)
    ? (raw.variants as ProductVariantRaw[]).map((v) => ({
        ...(v as unknown as ProductVariant),
        price_override: numOrNull(v.price_override),
        attributes:
          typeof v.attributes === "string"
            ? v.attributes
            : JSON.stringify((v.attributes as Record<string, unknown>) ?? {}),
      }))
    : Array.isArray((p as Product).variants)
      ? (p as Product).variants
      : [];
  return {
    ...(p as unknown as Record<string, unknown>),
    price: num(raw.price) ?? (p as Product).price ?? 0,
    discount_price: numOrNull(raw.discount_price) ?? (p as Product).discount_price ?? null,
    rating: num(raw.rating) ?? (p as Product).rating,
    variants,
  } as Product;
}

export function mapReview(r: ReviewRaw): Review {
  return {
    ...(r as unknown as Record<string, unknown>),
    rating: Number(r.rating) || 0,
    images: Array.isArray(r.images) ? r.images : [],
    is_verified: Boolean(r.is_verified),
  } as Review;
}

export const productsApi = {
  list: (query: ProductQuery = {}) =>
    api
      .get<Paginated<ProductRaw>>("/api/products", {
        query: query as Record<string, string | number | boolean | undefined>,
      })
      .then((res) => ({ ...res, items: res.items.map((item) => mapProduct(item)) })),
  get: (id: string) =>
    api.get<Product>(`/api/products/${id}`).then((p) => mapProduct(p as unknown as ProductRaw)),
  create: (data: Partial<Product>) =>
    api.post<Product>("/api/products", data).then((p) => mapProduct(p as unknown as ProductRaw)),
  update: (id: string, data: Partial<Product>) =>
    api
      .put<Product>(`/api/products/${id}`, data)
      .then((p) => mapProduct(p as unknown as ProductRaw)),
  remove: (id: string) => api.del<void>(`/api/products/${id}`),
  getReviews: (id: string) =>
    api
      .get<Review[]>(`/api/products/${id}/reviews`)
      .then((items) => items.map((item) => mapReview(item as unknown as ReviewRaw))),
  reviews: (id: string) =>
    api
      .get<Review[]>(`/api/products/${id}/reviews`)
      .then((items) => items.map((item) => mapReview(item as unknown as ReviewRaw))),
  related: (id: string) =>
    api
      .get<Paginated<ProductRaw>>(`/api/products/${id}/related`)
      .then((res) => ({ ...res, items: res.items.map((item) => mapProduct(item)) })),
  addReview: (id: string, data: { rating: number; comment: string; image_urls?: string[] }) =>
    api
      .post<Review>(`/api/products/${id}/reviews`, data)
      .then((r) => mapReview(r as unknown as ReviewRaw)),
  uploadImage: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post(`/api/products/${id}/images`, form);
  },
  deleteImage: (id: string, imageId: string) => api.del(`/api/products/${id}/images/${imageId}`),
  createVariant: (id: string, data: Partial<ProductVariant>) =>
    api.post<ProductVariant>(`/api/products/${id}/variants`, data),
  updateVariant: (id: string, variantId: string, data: Partial<ProductVariant>) =>
    api.put<ProductVariant>(`/api/products/${id}/variants/${variantId}`, data),
  deleteVariant: (id: string, variantId: string) =>
    api.del<void>(`/api/products/${id}/variants/${variantId}`),
};
