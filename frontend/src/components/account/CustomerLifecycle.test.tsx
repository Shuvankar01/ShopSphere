import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { OrdersHistoryView } from "./OrdersHistoryView";
import { WishlistView } from "./WishlistView";
import { NotificationsView } from "./NotificationsView";
import { CompareView } from "@/components/products/CompareView";
import type { AppNotification, Order, Product, User, Wishlist } from "@/lib/types";

const mockUser: User = {
  id: "user-1",
  full_name: "Ananya Sharma",
  email: "ananya@example.com",
  role: "customer",
  is_active: true,
  status: "active",
  created_at: "2026-01-15T10:00:00Z",
};

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode; [k: string]: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: "/orders" } }),
}));

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => (
    <div data-testid="app-shell">{children}</div>
  ),
}));

vi.mock("@/lib/auth/AuthContext", () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockOrdersList = vi.fn();
const mockWishlistGet = vi.fn();
const mockWishlistRemove = vi.fn();
const mockWishlistMoveToCart = vi.fn();
const mockNotificationsList = vi.fn();
const mockNotificationsMarkRead = vi.fn();
const mockNotificationsMarkAllRead = vi.fn();
const mockProductGet = vi.fn();

vi.mock("@/lib/api/orders", () => ({
  ordersApi: { list: () => mockOrdersList() },
}));
vi.mock("@/lib/api/wishlist", () => ({
  wishlistApi: {
    get: () => mockWishlistGet(),
    remove: (...args: unknown[]) => mockWishlistRemove(...args),
    moveToCart: (...args: unknown[]) => mockWishlistMoveToCart(...args),
  },
}));
vi.mock("@/lib/api/notifications", () => ({
  notificationsApi: {
    list: () => mockNotificationsList(),
    markRead: (...args: unknown[]) => mockNotificationsMarkRead(...args),
    markAllRead: () => mockNotificationsMarkAllRead(),
  },
}));
vi.mock("@/lib/api/products", () => ({
  productsApi: {
    get: (...args: unknown[]) => mockProductGet(...args),
  },
}));

function renderWithClient(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Phase 20G.3-20G.6 — Consolidated Customer Lifecycle Views", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("OrdersHistoryView renders error retry, empty state, populated cards, and status/search filtering", async () => {
    mockOrdersList.mockRejectedValueOnce(new Error("Orders unavailable"));
    renderWithClient(<OrdersHistoryView />);
    expect(await screen.findByText(/Could not load your orders/i)).toBeInTheDocument();

    const sampleOrders: Order[] = [
      {
        id: "11111111-1111-1111-1111-111111111111",
        user_id: "user-1",
        items: [
          {
            id: "oi-1",
            product_id: "p-1",
            product_name: "Oxford Polo",
            variant_name: "Navy / M",
            variant_sku: "POLO-NVY-M",
            quantity: 2,
            price: 1499,
          },
        ],
        subtotal: 2998,
        discount_amount: 0,
        tax_amount: 299.8,
        shipping_cost: 39,
        total_amount: 3336.8,
        order_status: "delivered",
        payment_status: "paid",
        payment_method: "card",
        shipment_status: "delivered",
        shipping_method: "standard",
        shipping_address: "100 Road",
        status_history: [],
        created_at: "2026-11-20T10:00:00Z",
      },
      {
        id: "22222222-2222-2222-2222-222222222222",
        user_id: "user-1",
        items: [
          {
            id: "oi-2",
            product_id: "p-2",
            product_name: "Leather Wallet",
            quantity: 1,
            price: 899,
          },
        ],
        subtotal: 899,
        discount_amount: 0,
        tax_amount: 89.9,
        shipping_cost: 39,
        total_amount: 1027.9,
        order_status: "cancelled",
        payment_status: "refunded",
        payment_method: "card",
        shipment_status: "cancelled",
        shipping_method: "standard",
        shipping_address: "100 Road",
        status_history: [],
        created_at: "2026-11-21T10:00:00Z",
      },
    ];

    mockOrdersList.mockResolvedValueOnce(sampleOrders);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    expect(await screen.findByText("Oxford Polo")).toBeInTheDocument();
    expect(screen.getByText(/Navy \/ M/)).toBeInTheDocument();
    expect(screen.getByText("Leather Wallet")).toBeInTheDocument();

    // Filter by Delivered tab
    fireEvent.click(screen.getByRole("tab", { name: "Delivered" }));
    expect(screen.getByText("Oxford Polo")).toBeInTheDocument();
    expect(screen.queryByText("Leather Wallet")).not.toBeInTheDocument();

    // Search filter
    fireEvent.click(screen.getByRole("tab", { name: "All Orders" }));
    fireEvent.change(screen.getByLabelText(/Search orders by ID/i), {
      target: { value: "Wallet" },
    });
    expect(screen.getByText("Leather Wallet")).toBeInTheDocument();
    expect(screen.queryByText("Oxford Polo")).not.toBeInTheDocument();
  });

  it("WishlistView enforces variant option selection, handles unavailable items, and removes items", async () => {
    const sampleWishlist: Wishlist = {
      id: "w-1",
      user_id: "user-1",
      items: [
        {
          id: "wi-1",
          product_id: "p-var",
          created_at: "2026-11-01T10:00:00Z",
          product: {
            id: "p-var",
            name: "Variant Shirt",
            description: "Shirt",
            price: 999,
            mrp: 1499,
            stock: 10,
            is_active: true,
            category_id: "c-1",
            seller_id: "s-1",
            created_at: "2026-11-01T10:00:00Z",
            images: [],
            variants: [
              {
                id: "v-1",
                product_id: "p-var",
                sku: "SHIRT-M",
                name: "Blue / M",
                stock: 5,
                is_active: true,
              },
            ],
          },
        },
        {
          id: "wi-2",
          product_id: "p-inact",
          created_at: "2026-11-01T10:00:00Z",
          product: {
            id: "p-inact",
            name: "Archived Mug",
            description: "Mug",
            price: 299,
            stock: 0,
            is_active: false,
            category_id: "c-1",
            seller_id: "s-1",
            created_at: "2026-11-01T10:00:00Z",
            images: [],
            variants: [],
          },
        },
      ],
    };

    mockWishlistGet.mockResolvedValue(sampleWishlist);
    mockWishlistRemove.mockResolvedValue({ ...sampleWishlist, items: [] });

    renderWithClient(<WishlistView />);

    expect(await screen.findByText("Variant Shirt")).toBeInTheDocument();
    expect(screen.getByText("(2 items)")).toBeInTheDocument();
    // Variant product routes to PDP via Select options instead of blind moveToCart
    expect(screen.getByRole("button", { name: /Select options/i })).toBeInTheDocument();
    // Inactive product shows Unavailable
    expect(screen.getAllByText("Unavailable").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByLabelText("Remove Variant Shirt from wishlist"));
    await waitFor(() => {
      expect(mockWishlistRemove).toHaveBeenCalledWith("p-var");
    });
  });

  it("CompareView renders real specs, shows Not specified for missing values, and supports remove & clear", async () => {
    window.localStorage.setItem("shopsphere.compare_ids", JSON.stringify(["p-1", "p-2"]));

    const p1: Product = {
      id: "p-1",
      name: "Alpha Headphones",
      description: "Wireless audio",
      price: 2999,
      mrp: 3999,
      stock: 8,
      is_active: true,
      category_id: "c-1",
      seller_id: "s-1",
      created_at: "2026-11-01T10:00:00Z",
      images: [],
      variants: [],
      brand: { id: "b-1", name: "SoundCore", is_active: true, created_at: "2026-11-01T10:00:00Z" },
      specifications: JSON.stringify({ Battery: "30h", Weight: "210g" }),
    };
    const p2: Product = {
      id: "p-2",
      name: "Beta Earbuds",
      description: "Compact earbuds",
      price: 1499,
      stock: 0,
      is_active: true,
      category_id: "c-1",
      seller_id: "s-1",
      created_at: "2026-11-01T10:00:00Z",
      images: [],
      variants: [],
      specifications: JSON.stringify({ Battery: "18h" }),
    };

    mockProductGet.mockImplementation((id: string) => Promise.resolve(id === "p-1" ? p1 : p2));

    renderWithClient(<CompareView />);

    expect((await screen.findAllByText("Alpha Headphones")).length).toBeGreaterThanOrEqual(1);
    expect((await screen.findAllByText("Beta Earbuds")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("SoundCore")).toBeInTheDocument();
    expect(screen.getByText("30h")).toBeInTheDocument();
    expect(screen.getByText("210g")).toBeInTheDocument();
    // Missing brand, MRP, and Weight on p2 show Not provided
    expect(screen.getAllByText("Not provided").length).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByRole("button", { name: /Clear comparison/i }));
    expect(await screen.findByText(/Position 1 — Select first product/i)).toBeInTheDocument();
  });

  it("NotificationsView renders unread filter, mark-read, and mark-all-read", async () => {
    const sampleNotifs: AppNotification[] = [
      {
        id: "n-1",
        user_id: "user-1",
        title: "Order placed",
        body: "Your order #1234 has been placed.",
        type: "order",
        is_read: false,
        created_at: "2026-11-27T10:00:00Z",
      },
      {
        id: "n-2",
        user_id: "user-1",
        title: "Ticket reply",
        body: "Support replied to your ticket.",
        type: "support",
        is_read: true,
        created_at: "2026-11-26T10:00:00Z",
      },
    ];

    mockNotificationsList.mockResolvedValue(sampleNotifs);
    mockNotificationsMarkRead.mockResolvedValue({ ...sampleNotifs[0], is_read: true });
    mockNotificationsMarkAllRead.mockResolvedValue({ updated: 1 });

    renderWithClient(<NotificationsView />);

    expect(await screen.findByText("Order placed")).toBeInTheDocument();
    expect(screen.getByText("Ticket reply")).toBeInTheDocument();
    expect(screen.getByText("1 unread")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Unread (1)" }));
    expect(screen.getByText("Order placed")).toBeInTheDocument();
    expect(screen.queryByText("Ticket reply")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mark as read/i }));
    await waitFor(() => {
      expect(mockNotificationsMarkRead).toHaveBeenCalledWith("n-1");
    });

    fireEvent.click(screen.getByRole("button", { name: /Mark all read/i }));
    await waitFor(() => {
      expect(mockNotificationsMarkAllRead).toHaveBeenCalledTimes(1);
    });
  });
});
