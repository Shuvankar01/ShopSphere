import { describe, it, expect, vi, beforeEach } from "vitest";
import { cartApi, mapCart } from "./cart";
import { api } from "./client";
import type { Cart } from "@/lib/types";

vi.mock("./client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  },
}));

describe("cartApi and mapCart variant handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mapCart normalizes variant price override and cart totals", () => {
    const rawCart = {
      id: "cart-1",
      user_id: "u-1",
      subtotal: "220.00",
      discount_amount: "20.00",
      total: "200.00",
      item_count: 1,
      items: [
        {
          id: "item-1",
          product_id: "prod-1",
          variant_id: "var-1",
          quantity: 2,
          unit_price: "110.00",
          product: {
            id: "prod-1",
            name: "Sweater",
            price: "100.00",
            stock: 10,
            images: [],
            variants: [],
          },
          variant: {
            id: "var-1",
            product_id: "prod-1",
            name: "L / Blue",
            sku: "SW-L-BLU",
            price_override: "110.00",
            stock: 5,
            is_active: true,
          },
        },
      ],
    } as unknown as Cart;

    const mapped = mapCart(rawCart);
    expect(mapped.subtotal).toBe(220);
    expect(mapped.discount_amount).toBe(20);
    expect(mapped.total).toBe(200);
    expect(mapped.items[0].unit_price).toBe(110);
    expect(mapped.items[0].variant?.price_override).toBe(110);
    expect(mapped.items[0].variant?.sku).toBe("SW-L-BLU");
  });

  it("cartApi.add passes variant_id in request body", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      id: "cart-1",
      user_id: "u-1",
      items: [],
      subtotal: 0,
      discount_amount: 0,
      total: 0,
    });

    await cartApi.add("prod-1", 2, "var-1");
    expect(api.post).toHaveBeenCalledWith("/api/cart/add", {
      product_id: "prod-1",
      quantity: 2,
      variant_id: "var-1",
    });
  });

  it("cartApi.buyNow passes variant_id in request body", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      id: "cart-1",
      user_id: "u-1",
      items: [],
      subtotal: 0,
      discount_amount: 0,
      total: 0,
    });

    await cartApi.buyNow("prod-1", 1, "var-2");
    expect(api.post).toHaveBeenCalledWith("/api/cart/buy-now", {
      product_id: "prod-1",
      quantity: 1,
      variant_id: "var-2",
    });
  });

  it("cartApi.update passes variant_id in request body", async () => {
    vi.mocked(api.put).mockResolvedValueOnce({
      id: "cart-1",
      user_id: "u-1",
      items: [],
      subtotal: 0,
      discount_amount: 0,
      total: 0,
    });

    await cartApi.update("prod-1", 3, "var-1");
    expect(api.put).toHaveBeenCalledWith("/api/cart/update", {
      product_id: "prod-1",
      quantity: 3,
      variant_id: "var-1",
    });
  });

  it("cartApi.remove includes variant_id parameter in query string", async () => {
    vi.mocked(api.del).mockResolvedValueOnce({
      id: "cart-1",
      user_id: "u-1",
      items: [],
      subtotal: 0,
      discount_amount: 0,
      total: 0,
    });

    await cartApi.remove("prod-1", "var-1");
    expect(api.del).toHaveBeenCalledWith("/api/cart/remove?product_id=prod-1&variant_id=var-1");
  });

  it("cartApi.remove works without variant_id for standard items", async () => {
    vi.mocked(api.del).mockResolvedValueOnce({
      id: "cart-1",
      user_id: "u-1",
      items: [],
      subtotal: 0,
      discount_amount: 0,
      total: 0,
    });

    await cartApi.remove("prod-1");
    expect(api.del).toHaveBeenCalledWith("/api/cart/remove?product_id=prod-1");
  });
});
