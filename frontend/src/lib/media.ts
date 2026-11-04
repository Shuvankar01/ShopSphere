import { BASE_URL } from "@/lib/api/client";

/**
 * Resolve stored image URLs for browser use.
 *
 * Catalog assets (`/images/...`) are served by the frontend's static files.
 * Uploaded files are stored by the backend and served by its `/uploads` mount,
 * so those need the API origin prefix. Absolute/data URLs are left untouched.
 */
export function resolveImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^(https?:)?\/\//i.test(url) || url.startsWith("data:")) return url;
  if (url.startsWith("/uploads/")) return `${BASE_URL}${url}`;
  return url;
}
