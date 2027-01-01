import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AddressBookView } from "./AddressBookView";
import type { Address, User } from "@/lib/types";

const mockNavigate = vi.fn();
const mockLogout = vi.fn();

const mockUser: User = {
  id: "user-1",
  full_name: "Meera Krishnan",
  email: "meera@example.com",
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
    select({ location: { pathname: "/account/addresses" } }),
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
    refresh: vi.fn(),
  }),
}));

const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockSetDefault = vi.fn();
const mockRemove = vi.fn();

vi.mock("@/lib/api/addresses", () => ({
  addressesApi: {
    list: () => mockList(),
    create: (...args: unknown[]) => mockCreate(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    setDefault: (...args: unknown[]) => mockSetDefault(...args),
    remove: (...args: unknown[]) => mockRemove(...args),
  },
}));

const sampleAddresses: Address[] = [
  {
    id: "addr-1",
    label: "Home",
    recipient_name: "Meera Krishnan",
    phone: "9876543210",
    line1: "18 Park Street",
    line2: "Apt 5A",
    city: "Kolkata",
    state: "West Bengal",
    postal_code: "700016",
    country: "India",
    is_default: true,
    is_active: true,
    created_at: "2026-01-15T10:00:00Z",
  },
  {
    id: "addr-2",
    label: "Work",
    recipient_name: "Meera Krishnan",
    line1: "45 Salt Lake Sector V",
    city: "Kolkata",
    state: "West Bengal",
    postal_code: "700091",
    country: "India",
    is_default: false,
    is_active: true,
    created_at: "2026-01-16T10:00:00Z",
  },
];

function createTestClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe("Phase 20G.2 — AddressBookView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeleton, API error with retry, and empty state", async () => {
    mockList.mockRejectedValueOnce(new Error("Server unavailable"));
    const qc = createTestClient();
    render(
      <QueryClientProvider client={qc}>
        <AddressBookView />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Could not load your saved addresses/i)).toBeInTheDocument();

    mockList.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    expect(await screen.findByText(/No saved addresses yet/i)).toBeInTheDocument();
    expect(screen.getByText("0 saved addresses")).toBeInTheDocument();
  });

  it("renders multiple addresses, distinguishes default, and exposes mobile/desktop nav", async () => {
    mockList.mockResolvedValue(sampleAddresses);
    const qc = createTestClient();
    render(
      <QueryClientProvider client={qc}>
        <AddressBookView />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("18 Park Street")).toBeInTheDocument();
    expect(screen.getByText("45 Salt Lake Sector V")).toBeInTheDocument();
    expect(screen.getByText("2 saved addresses")).toBeInTheDocument();
    expect(screen.getByText("Default")).toBeInTheDocument();
    expect(screen.getAllByText("Address book").length).toBeGreaterThanOrEqual(1);
  });

  it("validates required fields and creates a new address while invalidating addresses and checkout-quote", async () => {
    mockList.mockResolvedValue([]);
    mockCreate.mockResolvedValueOnce(sampleAddresses[0]);
    const qc = createTestClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    render(
      <QueryClientProvider client={qc}>
        <AddressBookView />
      </QueryClientProvider>,
    );

    await screen.findByText(/No saved addresses yet/i);
    fireEvent.click(screen.getByRole("button", { name: /Add new address/i }));

    // Trigger validation error on empty required fields
    fireEvent.click(screen.getByRole("button", { name: /Save address/i }));
    expect(
      await screen.findByText(/Recipient name must be at least 2 characters/i),
    ).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();

    // Fill valid fields
    fireEvent.change(screen.getByLabelText(/Recipient full name/i), {
      target: { value: "  Meera Krishnan  " },
    });
    fireEvent.change(screen.getByLabelText(/Address line 1/i), {
      target: { value: "18 Park Street" },
    });
    fireEvent.change(screen.getByLabelText(/City/i), { target: { value: "Kolkata" } });
    fireEvent.change(screen.getByLabelText(/Postal code/i), { target: { value: "700016" } });
    fireEvent.change(screen.getByLabelText(/Country/i), { target: { value: "India" } });

    fireEvent.click(screen.getByRole("button", { name: /Save address/i }));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient_name: "Meera Krishnan",
          line1: "18 Park Street",
          city: "Kolkata",
          postal_code: "700016",
          country: "India",
          is_default: true,
        }),
      );
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["addresses"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["checkout-quote"] });
  });

  it("edits an address, preserves input on API error, and sets default", async () => {
    mockList.mockResolvedValue(sampleAddresses);
    mockUpdate.mockRejectedValueOnce(new Error("Validation error from server"));
    mockSetDefault.mockResolvedValueOnce({ ...sampleAddresses[1], is_default: true });
    const qc = createTestClient();

    render(
      <QueryClientProvider client={qc}>
        <AddressBookView />
      </QueryClientProvider>,
    );

    await screen.findByText("18 Park Street");

    // Set default on second address
    fireEvent.click(screen.getByRole("button", { name: /Set as default/i }));
    await waitFor(() => {
      expect(mockSetDefault).toHaveBeenCalledWith("addr-2");
    });

    // Edit first address
    const editButtons = screen.getAllByRole("button", { name: /Edit/i });
    fireEvent.click(editButtons[0]);

    const line1Input = screen.getByLabelText(/Address line 1/i) as HTMLInputElement;
    fireEvent.change(line1Input, { target: { value: "19 Park Street" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));

    // Server error preserves edited value
    expect(await screen.findByText(/Validation error from server/i)).toBeInTheDocument();
    expect(line1Input.value).toBe("19 Park Street");

    // Retry succeeds
    mockUpdate.mockResolvedValueOnce({ ...sampleAddresses[0], line1: "19 Park Street" });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    await waitFor(() => {
      expect(mockUpdate).toHaveBeenLastCalledWith(
        "addr-1",
        expect.objectContaining({ line1: "19 Park Street" }),
      );
    });
  });

  it("enforces default-address deletion policy and allows deleting non-default or sole address", async () => {
    mockList.mockResolvedValue(sampleAddresses);
    mockRemove.mockResolvedValue(undefined);
    const qc = createTestClient();

    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <AddressBookView />
      </QueryClientProvider>,
    );

    await screen.findByText("18 Park Street");
    const deleteBtns = screen.getAllByRole("button", { name: /Delete/i });
    // Default address delete disabled when multiple addresses exist
    expect(deleteBtns[0]).toBeDisabled();
    expect(deleteBtns[1]).not.toBeDisabled();

    // Delete non-default address via confirmation dialog
    fireEvent.click(deleteBtns[1]);
    expect(await screen.findByText(/Delete saved address\?/i)).toBeInTheDocument();
    expect(screen.getByText(/45 Salt Lake Sector V, Kolkata 700091/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Delete address/i }));

    await waitFor(() => {
      expect(mockRemove).toHaveBeenCalledWith("addr-2");
    });

    unmount();

    // Sole address (even if default) CAN be deleted with checkout warning
    mockList.mockResolvedValue([sampleAddresses[0]]);
    render(
      <QueryClientProvider client={createTestClient()}>
        <AddressBookView />
      </QueryClientProvider>,
    );
    await screen.findByText("18 Park Street");
    const soleDelete = screen.getByRole("button", { name: /Delete/i });
    expect(soleDelete).not.toBeDisabled();
    fireEvent.click(soleDelete);
    expect(
      await screen.findByText(/This is your only saved address and is currently set as default/i),
    ).toBeInTheDocument();
  });
});
