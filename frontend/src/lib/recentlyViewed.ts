const STORAGE_KEY = "shopsphere.recently_viewed";
const MAX_ITEMS = 8;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function getRecentlyViewedIds(): string[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      .slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

export function recordRecentlyViewedId(productId: string): string[] {
  if (!isBrowser() || !productId.trim()) return [];
  const next = [productId, ...getRecentlyViewedIds().filter((id) => id !== productId)].slice(
    0,
    MAX_ITEMS,
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
  return next;
}
