import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProductCard } from "./ProductCard";
import type { Product } from "@/lib/types";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      children,
      to,
      params,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      params?: { id?: string };
      [key: string]: unknown;
    }) =>
      React.createElement(
        "a",
        { href: params?.id ? to.replace("$id", params.id) : to, ...rest },
        children,
      ),
  };
});

vi.mock("@/lib/auth/AuthContext", () => ({
  useAuth: () => ({ user: null }),
}));

const mockProduct: Product = {
  id: "p1",
  name: "Test Product",
  description: "A test product",
  price: 29.99,
  mrp: 49.99,
  discount_percentage: 40,
  stock: 10,
  image_url: "/images/test.jpg",
  category_id: "c1",
  category: { id: "c1", name: "Electronics", is_active: true },
  brand: null,
  seller_id: "s1",
  seller_name: "Demo Seller",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  images: [],
  variants: [],
  review_count: 0,
};

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("ProductCard (Phase 20J Image-Led Redesign)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders product image, title, category eyebrow, seller name, and INR price", () => {
    renderWithClient(<ProductCard product={mockProduct} />);

    const img = screen.getByRole("img", { name: "Test Product" });
    expect(img.getAttribute("src")).toBe("/images/test.jpg");
    expect(screen.getByText("Test Product")).not.toBeNull();
    expect(screen.getByText("Electronics")).not.toBeNull();
    expect(screen.getByText("Demo Seller")).not.toBeNull();
    expect(screen.getByText(/₹29\.99/)).not.toBeNull();
    expect(screen.getByText(/₹49\.99/)).not.toBeNull();
  });

  it("calculates genuine MRP discount percentage badge and savings", () => {
    renderWithClient(<ProductCard product={mockProduct} />);
    expect(screen.getByText("40% OFF")).not.toBeNull();
    expect(screen.getByText("40% off")).not.toBeNull();
  });

  it("shows neutral unavailable-image fallback (no literal 'No image') when image is missing or fails", () => {
    const productNoImage: Product = { ...mockProduct, image_url: undefined, images: [] };
    const { rerender } = renderWithClient(<ProductCard product={productNoImage} />);
    expect(screen.queryByText(/^No image$/i)).toBeNull();
    expect(screen.getByText("Image currently unavailable")).not.toBeNull();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ProductCard product={mockProduct} />
      </QueryClientProvider>,
    );
    const img = screen.getByRole("img", { name: "Test Product" });
    fireEvent.error(img);
    expect(screen.getByText("Image currently unavailable")).not.toBeNull();
  });

  it("renders genuine rating and review count only when both > 0", () => {
    const { rerender } = renderWithClient(<ProductCard product={mockProduct} />);
    expect(screen.queryByText("(0)")).toBeNull();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ProductCard product={{ ...mockProduct, rating: 4.5, review_count: 12 }} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("4.5")).not.toBeNull();
    expect(screen.getByText("(12)")).not.toBeNull();
  });

  it("removes Quick add while keeping accessible Wishlist and Compare buttons and card link", () => {
    renderWithClient(<ProductCard product={mockProduct} />);
    expect(screen.queryByRole("button", { name: /Quick add/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Add Test Product to comparison/i })).not.toBeNull();

    const wishlistBtn = screen.getByRole("button", { name: /Add to wishlist/i });
    const cardLink = screen.getByRole("link", { name: /Test Product/i });
    expect(cardLink.getAttribute("href")).toBe("/products/p1");
    expect(cardLink.contains(wishlistBtn)).toBe(false);
  });

  it("displays Out of stock badge when stock is 0", () => {
    renderWithClient(<ProductCard product={{ ...mockProduct, stock: 0 }} />);
    expect(screen.getByText("Out of stock")).not.toBeNull();
  });
});
