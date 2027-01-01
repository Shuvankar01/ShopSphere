/**
 * A guest who taps "Buy now" must be able to sign in and resume the exact
 * action. We keep the intent in sessionStorage (tab-scoped, cleared on
 * completion) and replay it once after login.
 */
export interface BuyNowIntent {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  return_to: string;
}

const KEY = "shopsphere:buy-now-intent";

export function saveBuyNowIntent(intent: BuyNowIntent): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(intent));
  } catch {
    /* storage may be unavailable (private mode) */
  }
}

export function readBuyNowIntent(): BuyNowIntent | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BuyNowIntent>;
    if (!parsed.product_id || !parsed.quantity || parsed.quantity < 1) return null;
    return {
      product_id: parsed.product_id,
      variant_id: parsed.variant_id ?? null,
      quantity: Math.floor(parsed.quantity),
      return_to: parsed.return_to || "/",
    };
  } catch {
    return null;
  }
}

export function clearBuyNowIntent(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}
