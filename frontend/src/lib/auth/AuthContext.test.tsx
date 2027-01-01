import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, renderHook, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";
import { tokenStore } from "./tokenStore";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Mock tokenStore
vi.mock("./tokenStore", () => ({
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

const mockUser = {
  id: "u1",
  full_name: "Test User",
  email: "test@example.com",
  role: "customer" as const,
  is_active: true,
  status: "active" as const,
  created_at: "2026-11-09T00:00:00Z",
};

const createWrapper =
  (queryClient: QueryClient) =>
  ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(AuthProvider, null, children),
    );

describe("AuthContext", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
    vi.clearAllMocks();
    vi.mocked(tokenStore.getAccess).mockReturnValue(null);
    vi.mocked(tokenStore.getRefresh).mockReturnValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes with no user when no token", () => {
    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    expect(result.current.user).toBeNull();
  });

  it("calls authApi.me on mount when access token exists", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(authApi.me).mockResolvedValue(mockUser);

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    // Wait for the async effect to complete
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(authApi.me).toHaveBeenCalled();
    expect(result.current.user).toEqual(mockUser);
  });

  it("clears tokens when me() fails with 401", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, "Unauthorized"));

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(tokenStore.clear).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
  });

  it("preserves tokens when me() is aborted or fails with a non-401 error", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(authApi.me).mockRejectedValue(new Error("AbortError"));

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(tokenStore.clear).not.toHaveBeenCalled();
    expect(result.current.user).toBeNull();
  });

  it("login sets tokens and user", async () => {
    vi.mocked(authApi.login).mockResolvedValue({
      access_token: "new-access",
      refresh_token: "new-refresh",
      token_type: "bearer",
      user: mockUser,
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.login("test@example.com", "password123");
    });

    expect(authApi.login).toHaveBeenCalledWith({
      email: "test@example.com",
      password: "password123",
    });
    expect(tokenStore.set).toHaveBeenCalledWith("new-access", "new-refresh");
    expect(result.current.user).toEqual(mockUser);
  });

  it("logout clears tokens and user", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(authApi.me).mockResolvedValue(mockUser);

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    // First log in via the effect
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.user).toEqual(mockUser);

    // Now logout
    await act(async () => {
      result.current.logout();
    });

    expect(tokenStore.clear).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
  });

  it("preserves tokens when refresh() is aborted", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(tokenStore.getRefresh).mockReturnValue("refresh-token");
    vi.mocked(authApi.me).mockResolvedValueOnce(mockUser);
    vi.mocked(authApi.refresh).mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.user).toEqual(mockUser);

    await act(async () => {
      await result.current.refresh();
    });

    expect(tokenStore.clear).not.toHaveBeenCalled();
    expect(result.current.user).toEqual(mockUser);
  });

  it("preserves tokens when refresh() hits a network error or 500", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(tokenStore.getRefresh).mockReturnValue("refresh-token");
    vi.mocked(authApi.me).mockResolvedValueOnce(mockUser);
    vi.mocked(authApi.refresh)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new ApiError(500, "Server Error"));

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      await result.current.refresh();
      await result.current.refresh();
    });

    expect(tokenStore.clear).not.toHaveBeenCalled();
    expect(result.current.user).toEqual(mockUser);
  });

  it("logs out when refresh() fails with genuine 401", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(tokenStore.getRefresh).mockReturnValue("bad-refresh-token");
    vi.mocked(authApi.me).mockResolvedValueOnce(mockUser);
    vi.mocked(authApi.refresh).mockRejectedValueOnce(new ApiError(401, "Invalid refresh token"));

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(tokenStore.clear).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
  });

  it("deduplicates concurrent refresh() calls (single-flight)", async () => {
    vi.mocked(tokenStore.getAccess).mockReturnValue("access-token");
    vi.mocked(tokenStore.getRefresh).mockReturnValue("refresh-token");
    vi.mocked(authApi.me).mockResolvedValue(mockUser);

    let resolveRefresh!: (v: {
      access_token: string;
      refresh_token: string;
      token_type: "bearer";
    }) => void;
    vi.mocked(authApi.refresh).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      const p1 = result.current.refresh();
      const p2 = result.current.refresh();
      resolveRefresh({
        access_token: "new-access",
        refresh_token: "new-refresh",
        token_type: "bearer",
      });
      await Promise.all([p1, p2]);
    });

    expect(authApi.refresh).toHaveBeenCalledTimes(1);
    expect(tokenStore.setAccess).toHaveBeenCalledWith("new-access");
    expect(tokenStore.setRefresh).toHaveBeenCalledWith("new-refresh");
  });

  it("useAuth throws outside AuthProvider", () => {
    let caughtError: Error | null = null;
    const TestComponent = () => {
      try {
        useAuth();
      } catch (e) {
        caughtError = e as Error;
      }
      return null;
    };
    render(React.createElement(TestComponent));
    expect(caughtError).not.toBeNull();
    expect((caughtError as unknown as Error).message).toContain(
      "useAuth must be used within AuthProvider",
    );
  });
});
