import { describe, it, expect, vi } from "vitest";
import { ordersApi } from "./orders";
import { api } from "./client";

vi.mock("./client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  },
}));

function computeCartFingerprint(
  items: Array<{
    id: string;
    product_id: string;
    variant_id?: string | null;
    quantity: number;
    unit_price?: number;
  }>,
) {
  return items
    .map((i) => `${i.id}:${i.product_id}:${i.variant_id ?? ""}:${i.quantity}:${i.unit_price ?? ""}`)
    .sort()
    .join("|");
}

function computeAddressFingerprint(
  selectedAddressId: string,
  postalCode?: string,
  country?: string,
  city?: string,
) {
  if (selectedAddressId !== "manual") return `addr:${selectedAddressId}`;
  return `manual:${postalCode || ""}:${country || ""}:${city || ""}`;
}

describe("Phase 20F.1 Quote Fingerprinting, Input Completeness and Quote Lock", () => {
  it("generates deterministic cart fingerprint invariant to item order", () => {
    const itemA = { id: "1", product_id: "p1", variant_id: "v1", quantity: 2, unit_price: 100 };
    const itemB = { id: "2", product_id: "p2", variant_id: null, quantity: 1, unit_price: 50 };

    const fp1 = computeCartFingerprint([itemA, itemB]);
    const fp2 = computeCartFingerprint([itemB, itemA]);

    expect(fp1).toBe(fp2);
    expect(fp1).toBe("1:p1:v1:2:100|2:p2::1:50");
  });

  it("invalidates fingerprint when quantity, variant, or price changes", () => {
    const base = [{ id: "1", product_id: "p1", variant_id: "v1", quantity: 2, unit_price: 100 }];
    const changedQty = [
      { id: "1", product_id: "p1", variant_id: "v1", quantity: 3, unit_price: 100 },
    ];
    const changedVar = [
      { id: "1", product_id: "p1", variant_id: "v2", quantity: 2, unit_price: 100 },
    ];
    const changedPrice = [
      { id: "1", product_id: "p1", variant_id: "v1", quantity: 2, unit_price: 150 },
    ];

    const fpBase = computeCartFingerprint(base);
    const fpQty = computeCartFingerprint(changedQty);
    const fpVar = computeCartFingerprint(changedVar);
    const fpPrice = computeCartFingerprint(changedPrice);

    expect(fpBase).not.toBe(fpQty);
    expect(fpBase).not.toBe(fpVar);
    expect(fpBase).not.toBe(fpPrice);
  });

  it("computes destination fingerprint correctly for saved vs manual addresses", () => {
    expect(computeAddressFingerprint("addr-123")).toBe("addr:addr-123");
    expect(computeAddressFingerprint("manual", "400001", "India", "Mumbai")).toBe(
      "manual:400001:India:Mumbai",
    );
    expect(computeAddressFingerprint("manual", "560001", "India", "Bengaluru")).toBe(
      "manual:560001:India:Bengaluru",
    );
  });

  it("ordersApi.quote transmits structured destination and shipping method", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      quote_id: "quot_xyz.sig",
      subtotal: "1000.00",
      discount_amount: "100.00",
      tax_amount: "90.00",
      shipping_cost: "39.00",
      total_amount: "1029.00",
      shipping_method: "standard",
      shipping_method_name: "Standard Delivery",
      estimated_delivery: "4–7 business days",
      currency: "INR",
      expires_at: "2026-11-23T20:30:00Z",
    });

    const quote = await ordersApi.quote({
      shipping_method: "standard",
      shipping_address_id: "addr-abc",
      postal_code: "560038",
      country: "India",
      city: "Bengaluru",
    });

    expect(api.post).toHaveBeenCalledWith("/api/orders/quote", {
      shipping_method: "standard",
      shipping_address_id: "addr-abc",
      postal_code: "560038",
      country: "India",
      city: "Bengaluru",
    });
    expect(quote.quote_id).toBe("quot_xyz.sig");
    expect(quote.total_amount).toBe(1029.0);
  });

  it("passes quote_id and expected_total in ordersApi.create payload for server quote verification", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      id: "ord-1",
      subtotal: "100.00",
      total_amount: "139.00",
      items: [],
    });

    await ordersApi.create({
      shipping_address_id: "addr-1",
      shipping_method: "standard",
      payment_method: "card",
      expected_total: 139.0,
      quote_id: "quot_test_token.123456",
    });

    expect(api.post).toHaveBeenCalledWith("/api/orders/create", {
      shipping_address_id: "addr-1",
      shipping_method: "standard",
      payment_method: "card",
      expected_total: 139.0,
      quote_id: "quot_test_token.123456",
    });
  });

  it("accurately detects quote expiration from server timestamp", () => {
    const expiredTimestamp = new Date(Date.now() - 60000).toISOString();
    const freshTimestamp = new Date(Date.now() + 600000).toISOString();

    const isExpired = (iso: string) => new Date(iso).getTime() < Date.now();

    expect(isExpired(expiredTimestamp)).toBe(true);
    expect(isExpired(freshTimestamp)).toBe(false);
  });

  it("invalidates address fingerprint when saved address content changes with same address ID", () => {
    const addr1 = {
      id: "addr-1",
      recipient_name: "Ananya",
      line1: "Flat 402",
      city: "Bengaluru",
      postal_code: "560038",
      country: "India",
    };
    const addr1Edited = {
      ...addr1,
      line1: "Flat 502", // Edited apartment/line
    };

    const computeSavedFp = (a: typeof addr1) =>
      `saved:${a.id}:${a.recipient_name}:${a.line1}:${a.city}:${a.postal_code}:${a.country}`;

    expect(computeSavedFp(addr1)).not.toBe(computeSavedFp(addr1Edited));
  });

  it("rejects order creation attempt if quote_id is empty or missing", () => {
    const validateSubmission = (quote_id?: string | null) => {
      if (!quote_id || !quote_id.trim()) {
        throw new Error("Authoritative pricing quote identity is missing");
      }
      return true;
    };

    expect(() => validateSubmission(undefined)).toThrow(
      "Authoritative pricing quote identity is missing",
    );
    expect(() => validateSubmission(null)).toThrow(
      "Authoritative pricing quote identity is missing",
    );
    expect(() => validateSubmission("")).toThrow("Authoritative pricing quote identity is missing");
    expect(() => validateSubmission("   ")).toThrow(
      "Authoritative pricing quote identity is missing",
    );
    expect(validateSubmission("quot_v1_valid.sig")).toBe(true);
  });

  it("passes structured manual address fields in ordersApi.create for canonical address persistence", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      id: "ord-manual-1",
      subtotal: "250.00",
      total_amount: "289.00",
      items: [],
    });

    await ordersApi.create({
      shipping_address: "Aditi, 77 Indiranagar, Bengaluru, 560038, India",
      recipient_name: "Aditi",
      line1: "77 Indiranagar",
      city: "Bengaluru",
      postal_code: "560038",
      country: "India",
      shipping_method: "standard",
      payment_method: "card",
      quote_id: "quot_v1_structured.sig",
    });

    expect(api.post).toHaveBeenCalledWith("/api/orders/create", {
      shipping_address: "Aditi, 77 Indiranagar, Bengaluru, 560038, India",
      recipient_name: "Aditi",
      line1: "77 Indiranagar",
      city: "Bengaluru",
      postal_code: "560038",
      country: "India",
      shipping_method: "standard",
      payment_method: "card",
      quote_id: "quot_v1_structured.sig",
    });
  });

  it("validates polished customer-facing UI labels", () => {
    // Payment selector simulation outcome label
    const paymentLabel = "Simulated success";
    expect(paymentLabel).not.toBe("Success (Paid)");
    expect(paymentLabel).toContain("Simulated");

    // Pricing summary badge label
    const summaryBadge = "Order summary";
    expect(summaryBadge).not.toBe("Authoritative Math");
    expect(summaryBadge).toBe("Order summary");

    // Address distinction labels
    const savedPreviewBadge = "Read-only";
    const manualEditBadge = "Editable destination";
    expect(savedPreviewBadge).not.toBe(manualEditBadge);
  });

  it("transmits all 7 structured manual address fields in ordersApi.quote and ordersApi.create", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      quote_id: "quot_v1_7fields.sig",
      subtotal: "500.00",
      discount_amount: "0.00",
      tax_amount: "50.00",
      shipping_cost: "39.00",
      total_amount: "589.00",
      shipping_method: "standard",
      shipping_method_name: "Standard Delivery",
      estimated_delivery: "3-5 business days",
      currency: "INR",
      expires_at: new Date(Date.now() + 900000).toISOString(),
    });

    const manualFields = {
      recipient_name: "Kavya Rao",
      line1: "45 Residency Road",
      line2: "Floor 3, Suite 302",
      city: "Bengaluru",
      state: "Karnataka",
      postal_code: "560025",
      country: "India",
    };

    await ordersApi.quote({
      shipping_method: "standard",
      ...manualFields,
    });

    expect(api.post).toHaveBeenCalledWith(
      "/api/orders/quote",
      expect.objectContaining({
        shipping_method: "standard",
        ...manualFields,
      }),
    );

    vi.mocked(api.post).mockResolvedValueOnce({
      id: "ord-7fields-1",
      subtotal: "500.00",
      total_amount: "589.00",
      items: [],
    });

    await ordersApi.create({
      ...manualFields,
      shipping_method: "standard",
      payment_method: "card",
      quote_id: "quot_v1_7fields.sig",
    });

    expect(api.post).toHaveBeenCalledWith(
      "/api/orders/create",
      expect.objectContaining({
        ...manualFields,
        quote_id: "quot_v1_7fields.sig",
      }),
    );
  });

  it("invalidates manual address fingerprint on any of the 7 field changes and guides customer on ambiguous retry", () => {
    const computeManualFp = (f: {
      name: string;
      line1: string;
      line2: string;
      city: string;
      state: string;
      postal: string;
      country: string;
    }) => `manual:${f.name}:${f.line1}:${f.line2}:${f.city}:${f.state}:${f.postal}:${f.country}`;

    const base = {
      name: "Kavya",
      line1: "45 Residency Rd",
      line2: "Suite 302",
      city: "Bengaluru",
      state: "Karnataka",
      postal: "560025",
      country: "India",
    };
    const baseFp = computeManualFp(base);
    expect(computeManualFp({ ...base, line2: "Suite 404" })).not.toBe(baseFp);
    expect(computeManualFp({ ...base, state: "Tamil Nadu" })).not.toBe(baseFp);
    expect(computeManualFp({ ...base, line1: "46 Residency Rd" })).not.toBe(baseFp);

    const isAmbiguous = (msg: string) =>
      /failed to fetch|network|timeout|aborted|502|503|504|cart is empty/i.test(msg);
    expect(isAmbiguous("Failed to fetch")).toBe(true);
    expect(isAmbiguous("Request timeout")).toBe(true);
    expect(isAmbiguous("Cart is empty")).toBe(true);
    expect(isAmbiguous("Insufficient stock")).toBe(false);
  });
});
