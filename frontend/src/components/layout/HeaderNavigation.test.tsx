import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CategoryNavigation } from "./CategoryNavigation";
import { AccountMenu } from "./AccountMenu";
import { SearchCombobox } from "./SearchCombobox";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { AppShell } from "./AppShell";
import { AnnouncementBar } from "../home/AnnouncementBar";
import { HeroCampaign } from "../home/HeroCampaign";
import { EditorialCurations } from "../home/EditorialCurations";
import { CategoryDiscovery } from "../home/CategoryDiscovery";
import { categoriesApi } from "@/lib/api/categories";
import type { Category } from "@/lib/types";

const mockNavigate = vi.fn();

const NINE_DEPT_FIXTURE: Category[] = [
  {
    id: "d1",
    name: "Electronics & Computers",
    slug: "electronics-and-computers",
    parent_id: null,
    is_active: true,
  },
  {
    id: "d2",
    name: "Clothing & Fashion",
    slug: "clothing-and-fashion",
    parent_id: null,
    is_active: true,
  },
  { id: "d3", name: "Footwear", slug: "footwear", parent_id: null, is_active: true },
  {
    id: "d4",
    name: "Bags & Accessories",
    slug: "bags-and-accessories",
    parent_id: null,
    is_active: true,
  },
  { id: "d5", name: "Home & Kitchen", slug: "home-and-kitchen", parent_id: null, is_active: true },
  {
    id: "d6",
    name: "Sports & Fitness",
    slug: "sports-and-fitness",
    parent_id: null,
    is_active: true,
  },
  {
    id: "d7",
    name: "Beauty & Personal Care",
    slug: "beauty-and-personal-care",
    parent_id: null,
    is_active: true,
  },
  { id: "d8", name: "Grocery", slug: "grocery", parent_id: null, is_active: true },
  {
    id: "d9",
    name: "Books & Education",
    slug: "books-and-education",
    parent_id: null,
    is_active: true,
  },
  { id: "c1", name: "Laptops", slug: "laptops", parent_id: "d1", is_active: true },
  { id: "c2", name: "Audio", slug: "audio", parent_id: "d1", is_active: true },
  { id: "c3", name: "Kids' Clothing", slug: "kids-clothing", parent_id: "d2", is_active: true },
  { id: "c4", name: "Cookware", slug: "cookware", parent_id: "d5", is_active: true },
];

vi.mock("embla-carousel-react", () => ({
  default: () => [
    vi.fn(),
    {
      on: vi.fn(),
      off: vi.fn(),
      scrollPrev: vi.fn(),
      scrollNext: vi.fn(),
      scrollTo: vi.fn(),
      selectedScrollSnap: () => 0,
    },
  ],
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    ...props
  }: {
    children: React.ReactNode;
    to?: string;
    search?: { category?: string; q?: string };
    [key: string]: unknown;
  }) => {
    const qs = search?.category
      ? `?category=${search.category}`
      : search?.q
        ? `?q=${search.q}`
        : "";
    return (
      <a href={`${to ?? ""}${qs}`} {...props}>
        {children}
      </a>
    );
  },
  useNavigate: () => mockNavigate,
  useRouterState: ({
    select,
  }: {
    select: (s: { location: { pathname: string; search: Record<string, unknown> } }) => unknown;
  }) =>
    select({
      location: {
        pathname: "/products",
        search: {},
      },
    }),
}));

vi.mock("@/lib/api/categories", () => ({
  categoriesApi: {
    list: vi.fn(),
  },
}));

vi.mock("@/lib/api/products", () => ({
  productsApi: {
    suggestions: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/lib/auth/AuthContext", () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}));

vi.mock("@/hooks/useCart", () => ({
  useCart: () => ({ data: { items: [] } }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Phase 20H.3 & 20I — 9-Department Hierarchy, Mega Menu, Mobile Accordion & Category Discovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("orders Header -> AnnouncementBar -> HeroCampaign inside AppShell", () => {
    vi.mocked(categoriesApi.list).mockResolvedValue([]);
    const { container } = renderWithQuery(
      <AppShell>
        <AnnouncementBar />
        <HeroCampaign banners={[]} />
      </AppShell>,
    );
    const header = container.querySelector("header")!;
    const aside = screen.getByLabelText("Announcement");
    const hero = screen.getByRole("region", { name: /Promotional campaign hero/i });

    expect(header.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aside.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aside.className).not.toContain("sticky");
  });

  it("renders full-width dark campaign carousel when banners are empty (no split editorial hero)", () => {
    renderWithQuery(<HeroCampaign banners={[]} />);
    expect(screen.getByRole("region", { name: /Promotional campaign hero/i })).toBeTruthy();
    expect(screen.getByText("Featured Campaign")).toBeTruthy();
    expect(screen.queryByText(/Commerce that/i)).toBeNull();
  });

  it("renders valid banner images and sanitizes literal 'No image' banner titles", () => {
    const { rerender } = renderWithQuery(
      <HeroCampaign
        banners={[
          {
            id: "b1",
            title: "Autumn Collection",
            image_url: "https://cdn.example.com/banner.webp",
            link_url: "/products",
            is_active: true,
            is_currently_active: true,
            starts_at: null,
            ends_at: null,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: null,
          },
        ]}
      />,
    );
    const img = screen.getByRole("img", { name: "Autumn Collection" });
    fireEvent.error(img);
    expect(screen.queryByRole("img", { name: "Autumn Collection" })).toBeNull();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <HeroCampaign
          banners={[
            {
              id: "b2",
              title: "No image",
              image_url: null,
              link_url: "/products",
              is_active: true,
              is_currently_active: true,
              starts_at: null,
              ends_at: null,
              created_at: "2026-01-01T00:00:00Z",
              updated_at: null,
            },
          ]}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText("No image")).toBeNull();
    expect(screen.getByText("Curated Marketplace Essentials")).toBeTruthy();
  });

  it("renders exactly 9 parent departments in canonical order with unclipped keyboard-accessible mega menu", async () => {
    vi.mocked(categoriesApi.list).mockResolvedValue(NINE_DEPT_FIXTURE);
    renderWithQuery(<CategoryNavigation />);

    const elecTrigger = await screen.findByRole("button", { name: /Electronics & Computers/i });
    const navEl = screen.getByLabelText("Category navigation");
    // Exactly 9 department entries (plus All Departments link = 10 items)
    expect(navEl.querySelectorAll("button, a").length).toBe(10);
    expect(screen.getByRole("link", { name: /Become a Seller/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Help Center/i })).toBeTruthy();

    // Keyboard ArrowDown opens mega menu outside overflow <nav>
    fireEvent.keyDown(elecTrigger, { key: "ArrowDown" });
    expect(elecTrigger.getAttribute("aria-expanded")).toBe("true");
    const laptopsLink = await screen.findByRole("menuitem", { name: /Laptops/i });
    expect(laptopsLink.getAttribute("href")).toBe("/products?category=laptops");
    expect(
      screen
        .getByRole("menuitem", { name: /View All Electronics & Computers/i })
        .getAttribute("href"),
    ).toBe("/products?category=electronics-and-computers");
    expect(navEl.contains(laptopsLink)).toBe(false);

    // Escape closes and restores focus
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(elecTrigger.getAttribute("aria-expanded")).toBe("false");
    });
  });

  it("renders mobile drawer accordion with 9 parents initially and enforces one-open-at-a-time", async () => {
    vi.mocked(categoriesApi.list).mockResolvedValue(NINE_DEPT_FIXTURE);
    renderWithQuery(<Header />);

    fireEvent.click(screen.getByRole("button", { name: /Open mobile navigation menu/i }));
    expect(await screen.findByText("BROWSE DEPARTMENTS")).toBeTruthy();

    const accordion = screen.getByRole("region", { name: /Department accordion/i });
    const elecBtn = accordion.querySelector("button");
    expect(elecBtn?.textContent).toContain("Electronics & Computers");
    expect(elecBtn?.getAttribute("aria-expanded")).toBe("false");

    // Expand Electronics & Computers
    fireEvent.click(elecBtn!);
    expect(elecBtn?.getAttribute("aria-expanded")).toBe("true");

    // Expanding Clothing & Fashion automatically collapses Electronics & Computers
    const clothingBtn = Array.from(accordion.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Clothing & Fashion"),
    )!;
    fireEvent.click(clothingBtn);
    expect(clothingBtn.getAttribute("aria-expanded")).toBe("true");
    expect(elecBtn?.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders 9 photo-backed department cards in CategoryDiscovery with graceful image fallback", () => {
    renderWithQuery(<CategoryDiscovery categories={NINE_DEPT_FIXTURE} />);
    const imgs = screen.getAllByRole("img");
    expect(imgs.length).toBe(9);
    expect(imgs[0].getAttribute("src")).toBe("/images/categories/electronics-and-computers.jpg");
    expect(imgs[8].getAttribute("src")).toBe("/images/categories/books-and-education.jpg");

    // Broken image triggers icon fallback without crashing
    fireEvent.error(imgs[0]);
    expect(screen.getAllByRole("img").length).toBe(8);
    expect(screen.getByText("Electronics & Computers")).toBeTruthy();
  });

  it("renders all three EditorialCurations cards and unified logged-out AccountMenu dropdown", () => {
    const logout = vi.fn();
    renderWithQuery(
      <>
        <EditorialCurations />
        <AccountMenu user={null} logout={logout} />
      </>,
    );
    expect(screen.getByText("Tech Essentials")).toBeTruthy();
    expect(screen.getByText("Modern Living Essentials")).toBeTruthy();
    expect(screen.getByText("Comfort & Daily Motion")).toBeTruthy();
    const trigger = screen.getByRole("button", { name: "Account menu" });
    fireEvent.click(trigger);
    expect(screen.getByText("New customer?")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Register" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Login" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Become a Seller" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Privacy Policy" })).toBeTruthy();
  });

  it("renders clean search shortcut and footer without Staff Control Center or mojibake", () => {
    const { container } = renderWithQuery(
      <>
        <SearchCombobox />
        <Footer />
      </>,
    );
    expect(container.querySelector("kbd")?.textContent).toMatch(/^(Ctrl K|⌘ K)$/);
    expect(container.textContent).not.toContain("âŒ");
    expect(container.textContent).not.toContain("â€¢");
    expect(container.textContent).not.toContain("Staff Control Center");
  });
});
