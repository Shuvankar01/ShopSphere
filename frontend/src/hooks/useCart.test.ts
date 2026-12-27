import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useCart } from "./useCart";
import { cartApi } from "@/lib/api/cart";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { tokenStore } from "@/lib/auth/tokenStore";
import { authApi } from "@/lib/api/auth";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Cart } from "@/lib/types";

// Mock cartApi
vi.mock("@/lib/api/cart", () => ({
  cartApi: {
    get: vi.fn(),
    add: vi.fn(),
    buyNow: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    applyCoupon: vi.fn(),
    removeCoupon: vi.fn(),
  },
}));

// Mock tokenStore
vi.mock("@/lib/auth/tokenStore", () => ({
  tokenStore: {
    getAccess: vi.fn(),
    getRefresh: vi.fn(),
    setAccess: vi.fn(),
    setRefresh: vi.fn(),
    clear: vi.fn(),
    set: vi.fn(),
  },
}));

// Mock authApi
vi.mock("@/lib/api/auth", () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(() => Promise.resolve()),
    me: vi.fn(),
    refresh: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const mockCart = {
  id: "c1",
  user_id: "u1",
  items: [
    {
      id: "ci1",
      product_id: "p1",
      product: {
        id: "p1",
        name: "Test Product",
        price: "29.99",
        stock: 10,
        is_active: true,
        images: [],
        variants: [],
      },
      quantity: 2,
      unit_price: "29.99",
    },
    {
      id: "ci2",
      product_id: "p2",
      product: {
        id: "p2",
        name: "Other Product",
        price: "15.00",
        stock: 5,
        is_active: true,
        images: [],
        variants: [],
      },
      quantity: 1,
      unit_price: "15.00",
    },
  ],
  subtotal: "74.98",
  discount_amount: "0.00",
  total: "74.98",
  coupon_code: null,
  item_count: 3,
};

const wrapperWithQueryClient =
  (queryClient: QueryClient) =>
  ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(AuthProvider, null, children),
    );

describe("useCart", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
    vi.resetAllMocks();
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(authApi.me).mockResolvedValue({
      id: "u1",
      full_name: "Test",
      email: "test@example.com",
      role: "customer",
      is_active: true,
      status: "active",
      created_at: "2026-01-01",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns cart data from the API", async () => {
    vi.mocked(cartApi.get).mockResolvedValue(mockCart as unknown as Cart);

    const { result } = renderHook(() => useCart(), {
      wrapper: wrapperWithQueryClient(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(cartApi.get).toHaveBeenCalled();
    expect(result.current.data).toEqual(mockCart);
  });

  it("is disabled when no user", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue(null);

    const { result } = renderHook(() => useCart(), {
      wrapper: wrapperWithQueryClient(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(cartApi.get).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });
});
