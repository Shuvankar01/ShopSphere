import { api } from "./client";
import { num, numOrNull } from "./normalize";
import type {
  Brand,
  CatalogRequest,
  Category,
  Paginated,
  Product,
  ProductAnswer,
  ProductImage,
  ProductQuestion,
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
  has_image?: boolean;
  sort?: "newest" | "price_asc" | "price_desc" | "rating" | "popularity" | "discount";
  seller_id?: string;
  page?: number;
  limit?: number;
  include_inactive?: boolean;
}

export type ProductRaw = Record<string, unknown>;
type ProductVariantRaw = Record<string, unknown>;
type ReviewRaw = Record<string, unknown>;
type ProductImageRaw = Record<string, unknown>;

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
  const images = Array.isArray(raw.images)
    ? (raw.images as ProductImageRaw[]).map((image) => ({
        ...(image as unknown as ProductImage),
        sort_order: Number(image.sort_order) || 0,
      }))
    : ((p as Product).images ?? []);
  return {
    ...(p as unknown as Record<string, unknown>),
    price: num(raw.price) ?? (p as Product).price ?? 0,
    mrp: numOrNull(raw.mrp) ?? (p as Product).mrp ?? null,
    discount_percentage:
      numOrNull(raw.discount_percentage) ?? (p as Product).discount_percentage ?? null,
    discount_price: numOrNull(raw.discount_price) ?? (p as Product).discount_price ?? null,
    rating: num(raw.rating) ?? (p as Product).rating,
    images,
    variants,
  } as Product;
}

export function mapReview(r: ReviewRaw): Review {
  return {
    ...(r as unknown as Record<string, unknown>),
    rating: Number(r.rating) || 0,
    images: Array.isArray(r.images) ? (r.images as Review["images"]) : [],
    is_verified: Boolean(r.is_verified),
  } as Review;
}

export interface ProductInput {
  name?: string;
  description?: string;
  short_description?: string | null;
  sku?: string | null;
  price?: number;
  mrp?: number | null;
  discount_percentage?: number | null;
  stock?: number;
  image_url?: string | null;
  specifications?: string | null;
  highlights?: string | null;
  category_id?: string;
  brand_id?: string | null;
  is_active?: boolean;
}

const uploadForm = (file: File) => {
  const form = new FormData();
  form.append("file", file);
  return form;
};

export const productsApi = {
  list: (query: ProductQuery = {}) =>
    api
      .get<Paginated<ProductRaw>>("/api/products", {
        query: query as Record<string, string | number | boolean | undefined>,
      })
      .then((res) => ({ ...res, items: res.items.map((item) => mapProduct(item)) })),
  get: (id: string) =>
    api.get<Product>(`/api/products/${id}`).then((p) => mapProduct(p as unknown as ProductRaw)),
  create: (data: ProductInput) =>
    api.post<Product>("/api/products", data).then((p) => mapProduct(p as unknown as ProductRaw)),
  update: (id: string, data: ProductInput) =>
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
  related: (id: string, hasImage: boolean = true) =>
    api
      .get<ProductRaw[]>(`/api/products/${id}/related`, {
        query: hasImage ? { has_image: true } : undefined,
      })
      .then((items) => items.map((item) => mapProduct(item))),
  suggestions: (q: string) =>
    api.get<string[]>(`/api/products/search/suggestions?q=${encodeURIComponent(q)}`),
  addReview: (
    id: string,
    data: { rating: number; comment?: string | null; image_urls?: string[] },
  ) =>
    api
      .post<Review>(`/api/products/${id}/reviews`, data)
      .then((r) => mapReview(r as unknown as ReviewRaw)),
  uploadReviewImage: (id: string, file: File) =>
    api
      .post<{ url: string }>(`/api/products/${id}/reviews/images`, uploadForm(file))
      .then((r) => r.url),
  voteHelpful: (reviewId: string) =>
    api.post<{ helpful_count: number }>(`/api/reviews/${reviewId}/vote`),
  reportReview: (reviewId: string, reason: string, details?: string) =>
    api.post<{ status: string }>(`/api/reviews/${reviewId}/report`, { reason, details }),
  replyReview: (reviewId: string, response: string) =>
    api.post<Review>(`/api/reviews/${reviewId}/reply`, { response }),
  getQuestions: (productId: string) =>
    api.get<ProductQuestion[]>(`/api/products/${productId}/questions`),
  askQuestion: (productId: string, question: string) =>
    api.post<ProductQuestion>(`/api/products/${productId}/questions`, { question }),
  answerQuestion: (questionId: string, answer: string) =>
    api.post<ProductAnswer>(`/api/questions/${questionId}/answers`, { answer }),
  listImages: (id: string) => api.get<ProductImage[]>(`/api/products/${id}/images`),
  addImage: (id: string, data: { url: string; alt_text?: string | null; sort_order?: number }) =>
    api.post<ProductImage>(`/api/products/${id}/images`, data),
  uploadImage: (id: string, file: File) =>
    api.post<ProductImage>(`/api/products/${id}/images/upload`, uploadForm(file)),
  reorderImages: (id: string, imageIds: string[], primaryImageId?: string | null) =>
    api.put<ProductImage[]>(`/api/products/${id}/images/reorder`, {
      image_ids: imageIds,
      primary_image_id: primaryImageId ?? null,
    }),
  deleteImage: (id: string, imageId: string) => api.del(`/api/products/${id}/images/${imageId}`),
  createVariant: (id: string, data: Partial<ProductVariant>) =>
    api.post<ProductVariant>(`/api/products/${id}/variants`, data),
  updateVariant: (id: string, variantId: string, data: Partial<ProductVariant>) =>
    api.put<ProductVariant>(`/api/products/${id}/variants/${variantId}`, data),
  deleteVariant: (id: string, variantId: string) =>
    api.del<void>(`/api/products/${id}/variants/${variantId}`),
};

export const catalogRequestsApi = {
  list: (status?: string) =>
    api.get<CatalogRequest[]>(
      `/api/catalog-requests${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  create: (data: {
    request_type: "category" | "brand";
    name: string;
    description?: string | null;
  }) => api.post<CatalogRequest>("/api/catalog-requests", data),
  review: (id: string, data: { action: "approve" | "reject"; review_note?: string | null }) =>
    api.post<CatalogRequest>(`/api/catalog-requests/${id}/review`, data),
};

export const categoriesAdminApi = {
  create: (data: { name: string; description?: string | null; parent_id?: string | null }) =>
    api.post<Category>("/api/categories", data),
  update: (
    id: string,
    data: {
      name?: string;
      description?: string | null;
      parent_id?: string | null;
      is_active?: boolean;
    },
  ) => api.put<Category>(`/api/categories/${id}`, data),
};

export const brandsAdminApi = {
  create: (data: { name: string; description?: string | null; logo_url?: string | null }) =>
    api.post<Brand>("/api/brands", data),
  update: (
    id: string,
    data: {
      name?: string;
      description?: string | null;
      logo_url?: string | null;
      is_active?: boolean;
    },
  ) => api.put<Brand>(`/api/brands/${id}`, data),
};
