import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProductGrid } from "./ProductGrid";
import type { Product } from "@/lib/types";

// Mock Link from @tanstack/react-router since it requires RouterProvider
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to }: { children: React.ReactNode; to: string }) =>
      React.createElement("a", { href: to }, children),
  };
});

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const mockProduct: Product = {
  id: "p1",
  name: "Test Product",
  description: "A test product",
  price: 29.99,
  stock: 10,
  category_id: "c1",
  category: { id: "c1", name: "Electronics", is_active: true },
  brand: null,
  seller_id: "s1",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  images: [],
  variants: [],
  review_count: 0,
};

describe("ProductGrid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeletons when loading", () => {
    renderWithClient(<ProductGrid products={[]} loading={true} />);

    // Should render skeleton elements (divs with animate-pulse class)
    expect(document.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("renders empty message when no products and not loading", () => {
    renderWithClient(<ProductGrid products={[]} loading={false} empty="No products found." />);

    expect(screen.getByText("No products found.")).not.toBeNull();
  });

  it("renders product cards when products are provided", () => {
    renderWithClient(<ProductGrid products={[mockProduct]} loading={false} />);

    expect(screen.getByText("Test Product")).not.toBeNull();
  });

  it("renders custom empty message", () => {
    renderWithClient(<ProductGrid products={[]} loading={false} empty="Nothing here." />);

    expect(screen.getByText("Nothing here.")).not.toBeNull();
  });
});
