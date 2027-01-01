import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AccountDashboardView } from "./AccountDashboardView";
import { ProfileCentreView } from "./ProfileCentreView";
import { AccountShell } from "./AccountShell";
import type { User } from "@/lib/types";

const mockNavigate = vi.fn();
const mockLogout = vi.fn();
const mockRefresh = vi.fn().mockResolvedValue(undefined);
let mockPathname = "/dashboard";
let mockUser: User | null = {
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
  useNavigate: () => mockNavigate,
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: mockPathname } }),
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
    logout: mockLogout,
    refresh: mockRefresh,
  }),
}));

const mockOrdersList = vi.fn();
const mockWishlistGet = vi.fn();
const mockAddressesList = vi.fn();
const mockAddressUpdate = vi.fn();
const mockAddressSetDefault = vi.fn();
const mockUpdateProfile = vi.fn();
const mockChangePassword = vi.fn();

vi.mock("@/lib/api/orders", () => ({
  ordersApi: { list: () => mockOrdersList() },
}));
vi.mock("@/lib/api/wishlist", () => ({
  wishlistApi: { get: () => mockWishlistGet() },
}));
vi.mock("@/lib/api/addresses", () => ({
  addressesApi: {
    list: () => mockAddressesList(),
    create: vi.fn(),
    update: (...args: unknown[]) => mockAddressUpdate(...args),
    setDefault: (...args: unknown[]) => mockAddressSetDefault(...args),
    remove: vi.fn(),
  },
}));
vi.mock("@/lib/api/users", () => ({
  usersApi: {
    updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
  },
}));
vi.mock("@/lib/api/auth", () => ({
  authApi: {
    changePassword: (...args: unknown[]) => mockChangePassword(...args),
  },
}));

function renderWithQuery(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Phase 20G.1 — Customer Account Centre", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/dashboard";
    mockUser = {
      id: "user-1",
      full_name: "Ananya Sharma",
      email: "ananya@example.com",
      role: "customer",
      is_active: true,
      status: "active",
      created_at: "2026-01-15T10:00:00Z",
    };
    mockOrdersList.mockResolvedValue([]);
    mockWishlistGet.mockResolvedValue({ id: "w1", user_id: "user-1", items: [] });
    mockAddressesList.mockResolvedValue([]);
  });

  it("renders account hub with real counts and empty states", async () => {
    renderWithQuery(<AccountDashboardView />);

    expect(screen.getByRole("heading", { name: /Welcome back, Ananya/i })).toBeInTheDocument();
    expect(await screen.findByText(/No orders placed yet/i)).toBeInTheDocument();
    expect(await screen.findByText(/No saved addresses yet/i)).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Account navigation" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Account sections" })).toBeInTheDocument();
  });

  it("handles loading and API error states safely in dashboard", async () => {
    mockOrdersList.mockRejectedValueOnce(new Error("Network error"));
    mockAddressesList.mockRejectedValueOnce(new Error("Network error"));
    renderWithQuery(<AccountDashboardView />);

    expect(await screen.findByText(/Could not load your orders/i)).toBeInTheDocument();
    expect(await screen.findByText(/Could not load your saved addresses/i)).toBeInTheDocument();
  });

  it("renders customer vs seller vs admin navigation and supports sign-out", () => {
    mockUser = { ...mockUser!, role: "seller" };
    const { rerender } = renderWithQuery(
      <AccountShell>
        <div>Body</div>
      </AccountShell>,
    );
    expect(screen.getAllByText("Seller workspace").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Control center")).not.toBeInTheDocument();

    mockUser = { ...mockUser!, role: "admin" };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AccountShell>
          <div>Body</div>
        </AccountShell>
      </QueryClientProvider>,
    );
    expect(screen.getAllByText("Control center").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Account overview")).not.toBeInTheDocument();

    const signOutButtons = screen.getAllByRole("button", { name: /Sign out/i });
    fireEvent.click(signOutButtons[0]);
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/login" });
  });

  it("handles missing optional profile fields gracefully", () => {
    mockUser = {
      id: "user-2",
      full_name: "",
      email: "member@example.com",
      role: "customer",
      is_active: true,
      status: "active",
      created_at: "2026-01-15T10:00:00Z",
    };
    renderWithQuery(
      <AccountShell>
        <div>Body</div>
      </AccountShell>,
    );
    expect(screen.getByText("ShopSphere Member")).toBeInTheDocument();
  });

  it("validates profile form, keeps protected fields read-only, and handles save success & error", async () => {
    mockPathname = "/profile";
    mockUpdateProfile.mockRejectedValueOnce(new Error("An account with this email already exists"));
    renderWithQuery(<ProfileCentreView />);

    const nameInput = screen.getByLabelText("Full name") as HTMLInputElement;
    const emailInput = screen.getByLabelText("Email address") as HTMLInputElement;

    // Protected fields are read-only text metadata, not editable inputs
    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.getByText("Account role")).toBeInTheDocument();
    expect(screen.getByText("Account status")).toBeInTheDocument();

    // Validation error on short name
    fireEvent.change(nameInput, { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    await waitFor(() => {
      expect(mockUpdateProfile).not.toHaveBeenCalled();
    });

    // Server 409 error preserves unsaved input
    fireEvent.change(nameInput, { target: { value: "Ananya Updated" } });
    fireEvent.change(emailInput, { target: { value: "taken@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(
      await screen.findByText(/An account with this email already exists/i),
    ).toBeInTheDocument();
    expect(nameInput.value).toBe("Ananya Updated");
    expect(emailInput.value).toBe("taken@example.com");

    // Success calls refresh() and shows confirmation
    mockUpdateProfile.mockResolvedValueOnce({ ...mockUser, full_name: "Ananya Updated" });
    fireEvent.change(emailInput, { target: { value: "ananya.new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(await screen.findByText(/Your profile details have been updated/i)).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("validates password confirmation and clears fields on password update success", async () => {
    mockPathname = "/profile";
    mockChangePassword.mockResolvedValueOnce(undefined);
    renderWithQuery(<ProfileCentreView />);

    const cur = screen.getByLabelText("Current password") as HTMLInputElement;
    const next = screen.getByLabelText("New password") as HTMLInputElement;
    const conf = screen.getByLabelText("Confirm new password") as HTMLInputElement;

    fireEvent.change(cur, { target: { value: "OldPass123!" } });
    fireEvent.change(next, { target: { value: "NewPass123!" } });
    fireEvent.change(conf, { target: { value: "Mismatch123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Update password/i }));

    expect(await screen.findByText(/New passwords do not match/i)).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();

    fireEvent.change(conf, { target: { value: "NewPass123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Update password/i }));

    expect(await screen.findByText(/Your current session remains active/i)).toBeInTheDocument();
    expect(cur.value).toBe("");
    expect(next.value).toBe("");
    expect(conf.value).toBe("");
  });

  it("renders saved addresses, supports edit and default toggle, and blocks deleting default when multiple exist", async () => {
    mockPathname = "/profile";
    mockAddressesList.mockResolvedValue([
      {
        id: "addr-1",
        user_id: "user-1",
        label: "Home",
        recipient_name: "Ananya Sharma",
        line1: "12 MG Road",
        city: "Bengaluru",
        postal_code: "560001",
        country: "India",
        is_default: true,
        is_active: true,
      },
      {
        id: "addr-2",
        user_id: "user-1",
        label: "Office",
        recipient_name: "Ananya Sharma",
        line1: "45 Residency Rd",
        city: "Bengaluru",
        postal_code: "560025",
        country: "India",
        is_default: false,
        is_active: true,
      },
    ]);
    mockAddressSetDefault.mockResolvedValueOnce({ id: "addr-2", is_default: true });

    renderWithQuery(<ProfileCentreView />);

    expect(await screen.findByText("12 MG Road")).toBeInTheDocument();
    expect(screen.getByText("45 Residency Rd")).toBeInTheDocument();
    expect(screen.getByText("Default")).toBeInTheDocument();

    // Default address delete button is disabled while another address exists
    const deleteButtons = screen.getAllByRole("button", { name: /Delete/i });
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).not.toBeDisabled();

    // Set default works
    fireEvent.click(screen.getByRole("button", { name: /Set default/i }));
    await waitFor(() => {
      expect(mockAddressSetDefault).toHaveBeenCalledWith("addr-2");
    });
  });
});
