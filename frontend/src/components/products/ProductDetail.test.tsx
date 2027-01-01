import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProductDetail } from "@/routes/products_.$id";
import { productsApi } from "@/lib/api/products";
import { cartApi } from "@/lib/api/cart";
import { wishlistApi } from "@/lib/api/wishlist";
import { toast } from "sonner";
import type { Product } from "@/lib/types";

// Mock AppShell layout to isolate PDP testing without whole router tree
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "app-shell" }, children),
}));

// Mock router useParams and useNavigate
const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useRouterState: () => "/",
    useRouter: () => ({ navigate: mockNavigate }),
    createFileRoute: () => () => ({
      useParams: () => ({ id: "prod-100" }),
      useNavigate: () => mockNavigate,
    }),
    Link: ({ children, to }: { children: React.ReactNode; to: string }) =>
      React.createElement("a", { href: to }, children),
  };
});

// Mock Auth
let mockUser: { id: string; email: string; role: string } | null = null;
vi.mock("@/lib/auth/AuthContext", () => ({
  useAuth: () => ({ user: mockUser }),
}));

// Mock Sonner toast
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

// Mock APIs
vi.mock("@/lib/api/products", () => ({
  productsApi: {
    get: vi.fn(),
    reviews: vi.fn(),
    getQuestions: vi.fn(),
    related: vi.fn(),
    voteHelpful: vi.fn(),
    reportReview: vi.fn(),
    replyReview: vi.fn(),
    askQuestion: vi.fn(),
    answerQuestion: vi.fn(),
  },
}));

vi.mock("@/lib/api/cart", () => ({
  cartApi: {
    add: vi.fn(),
    buyNow: vi.fn(),
  },
}));

vi.mock("@/lib/api/wishlist", () => ({
  wishlistApi: {
    get: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
  },
}));

const baseProduct: Product = {
  id: "prod-100",
  name: "Signature Merino Wool Sweater",
  description: "A premium merino wool sweater crafted for lasting comfort.",
  price: 2499,
  mrp: 3499,
  discount_percentage: 28.58,
  stock: 12,
  image_url: "/uploads/sweater-main.jpg",
  category_id: "cat-1",
  category: { id: "cat-1", name: "Apparel", is_active: true },
  brand_id: "brand-1",
  brand: { id: "brand-1", name: "ShopSphere Studio", is_active: true, created_at: "2026-01-01" },
  seller_id: "seller-42",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  images: [
    { id: "img-1", product_id: "prod-100", url: "/uploads/sweater-1.jpg", sort_order: 0 },
    { id: "img-2", product_id: "prod-100", url: "/uploads/sweater-2.jpg", sort_order: 1 },
  ],
  variants: [],
  rating: 4.8,
  review_count: 5,
};

function renderPDP() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ProductDetail />
    </QueryClientProvider>,
  );
}

describe("ProductDetail Component (Phase 20E.1 Acceptance Hardening)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = null;
    vi.mocked(productsApi.get).mockResolvedValue(baseProduct);
    vi.mocked(productsApi.reviews).mockResolvedValue([]);
    vi.mocked(productsApi.getQuestions).mockResolvedValue([]);
    vi.mocked(productsApi.related).mockResolvedValue([]);
    vi.mocked(wishlistApi.get).mockResolvedValue({ id: "w1", user_id: "u1", items: [] });
  });

  it("1. renders single and multiple images with safe gallery bounds", async () => {
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();
    expect(screen.getByText("1 / 2")).toBeTruthy();
    const thumbnails = screen.getAllByRole("button", { name: /Show image/i });
    expect(thumbnails.length).toBe(2);
  });

  it("2. handles missing optional brand and category fields gracefully", async () => {
    vi.mocked(productsApi.get).mockResolvedValue({
      ...baseProduct,
      brand: null,
      category: null,
      mrp: null,
      rating: undefined,
      review_count: 0,
    });

    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();
    expect(screen.getByRole("link", { name: "Catalog" })).toBeTruthy();
    expect(screen.getByText(/No ratings yet/i)).toBeTruthy();
  });

  it("3. validates truthful MRP comparison (strikethrough only when MRP > price)", async () => {
    vi.mocked(productsApi.get).mockResolvedValue({
      ...baseProduct,
      price: 2499,
      mrp: 2499,
    });

    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();
    expect(screen.queryByText(/% OFF/i)).toBeNull();
  });

  it("4. handles multi-attribute variant discovery (e.g. Size and Color)", async () => {
    const multiAttrProduct: Product = {
      ...baseProduct,
      variants: [
        {
          id: "var-m-navy",
          product_id: "prod-100",
          sku: "SWTR-NAVY-M",
          name: "Navy / M",
          attributes: JSON.stringify({ Color: "Navy", Size: "M" }),
          price_override: 2499,
          stock: 6,
          is_active: true,
        },
        {
          id: "var-l-navy",
          product_id: "prod-100",
          sku: "SWTR-NAVY-L",
          name: "Navy / L",
          attributes: JSON.stringify({ Color: "Navy", Size: "L" }),
          price_override: 2699,
          stock: 4,
          is_active: true,
        },
      ],
    };
    vi.mocked(productsApi.get).mockResolvedValue(multiAttrProduct);

    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    expect(screen.getByRole("radiogroup", { name: "Color" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Size" })).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Navy" }));
    fireEvent.click(screen.getByRole("radio", { name: "L" }));

    expect(screen.getByText("SKU: SWTR-NAVY-L")).toBeTruthy();
  });

  it("5. prevents Add to Cart when variants exist but required options are not selected", async () => {
    const variantProduct: Product = {
      ...baseProduct,
      variants: [
        {
          id: "var-1",
          product_id: "prod-100",
          sku: "SWTR-S",
          name: "Small",
          price_override: null,
          stock: 5,
          is_active: true,
        },
      ],
    };
    vi.mocked(productsApi.get).mockResolvedValue(variantProduct);
    mockUser = { id: "user-1", email: "customer@test.com", role: "customer" };

    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    const addBtns = screen.getAllByRole("button", { name: /Add to cart/i });
    fireEvent.click(addBtns[0]);

    expect(toast.error).toHaveBeenCalledWith("Please select an option before adding to cart");
    expect(screen.getByRole("alert").textContent).toContain(
      "Please select an option before adding to cart",
    );
    expect(cartApi.add).not.toHaveBeenCalled();
  });

  it("6. clamps quantity changes within strictly valid boundaries [1, stock]", async () => {
    vi.mocked(productsApi.get).mockResolvedValue({
      ...baseProduct,
      stock: 3,
    });

    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    const decBtn = screen.getByLabelText("Decrease quantity") as HTMLButtonElement;
    const incBtn = screen.getByLabelText("Increase quantity") as HTMLButtonElement;
    const qtyInput = screen.getByLabelText("Selected quantity") as HTMLInputElement;

    expect(qtyInput.value).toBe("1");
    expect(decBtn.disabled).toBe(true);

    fireEvent.click(incBtn);
    expect(qtyInput.value).toBe("2");
    fireEvent.click(incBtn);
    expect(qtyInput.value).toBe("3");
    expect(incBtn.disabled).toBe(true);

    fireEvent.change(qtyInput, { target: { value: "100" } });
    expect(qtyInput.value).toBe("3");

    fireEvent.change(qtyInput, { target: { value: "-5" } });
    expect(qtyInput.value).toBe("1");
  });

  it("7. unauthenticated purchase redirects to /login with redirect query param", async () => {
    mockUser = null;
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    const addBtns = screen.getAllByRole("button", { name: /Add to cart/i });
    fireEvent.click(addBtns[0]);

    expect(toast.info).toHaveBeenCalledWith("Sign in to add items to your cart");
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/login",
      search: { redirect: "/products/prod-100" },
    });
  });

  it("8. renders truthful commercial claims (removes unsupported free shipping, fake badges)", async () => {
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    expect(screen.getByText("Standard Delivery")).toBeTruthy();
    expect(screen.queryByText(/Free delivery on qualified orders/i)).toBeNull();

    expect(screen.getByText("Independent Marketplace Seller")).toBeTruthy();
    expect(screen.queryByText("Verified Marketplace Merchant")).toBeNull();
    expect(screen.queryByText("GST Registered")).toBeNull();

    expect(screen.getByText("In Stock · 12 available")).toBeTruthy();
    expect(screen.queryByText(/Ready to dispatch/i)).toBeNull();
  });

  it("9. renders empty reviews and Q&A state honestly without synthetic items", async () => {
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    expect(screen.getByText("No customer reviews yet")).toBeTruthy();
    expect(screen.getByText(/No questions asked yet/i)).toBeTruthy();
  });

  it("10. synchronizes mobile sticky purchase bar with active variant and pricing", async () => {
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    const stickyRegion = screen.getByRole("region", { name: "Quick purchase bar" });
    expect(stickyRegion).toBeTruthy();
    expect(stickyRegion.textContent).toContain("₹2,499.00");
    expect(stickyRegion.textContent).toContain("In stock (12)");
  });

  it("11. requires intentional rating selection before review submission", async () => {
    mockUser = { id: "user-1", email: "customer@test.com", role: "customer" };
    renderPDP();
    const heading = (await screen.findAllByText("Signature Merino Wool Sweater"))[0];
    expect(heading).toBeTruthy();

    const submitBtn = screen.getByRole("button", { name: /Submit Review/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    expect(screen.getByText("Select a rating (required)")).toBeTruthy();

    // Choose 4 stars
    const starBtn = screen.getByRole("radio", { name: "4 of 5 stars" });
    fireEvent.click(starBtn);

    expect(screen.getByText("4 / 5 stars")).toBeTruthy();
    expect(submitBtn.disabled).toBe(false);
  });
});
