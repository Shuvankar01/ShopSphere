/**
 * Money is stored and transported in INR (Decimal-string on the wire). All
 * display formatting goes through this helper so the whole app uses the same
 * en-IN conventions, e.g. ₹1,44,900.00.
 */
export const formatCurrency = (n: number | string | null | undefined, currency = "INR") => {
  const value = Number(n ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
};

/** Percentage saved, derived from MRP and selling price. */
export const discountPercent = (
  sellingPrice: number | null | undefined,
  mrp: number | null | undefined,
): number | null => {
  const price = Number(sellingPrice ?? 0);
  const list = Number(mrp ?? 0);
  if (!Number.isFinite(price) || !Number.isFinite(list) || list <= price || list <= 0) {
    return null;
  }
  return Math.round(((list - price) / list) * 10000) / 100;
};

export const formatDate = (s: string) =>
  new Date(s).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" });

export const formatDateTime = (s: string) =>
  new Date(s).toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
