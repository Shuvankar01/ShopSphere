import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { request, api, ApiError, BASE_URL, refreshAccessToken } from "./client";
import { tokenStore } from "@/lib/auth/tokenStore";

// Mock fetch globally
const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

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

describe("API client", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.clearAllMocks();
    // Default: no access token
    vi.mocked(tokenStore.getAccess).mockReturnValue(null);
    vi.mocked(tokenStore.getRefresh).mockReturnValue(null);
  });

  afterEach(() => {
    mockFetch.mockReset();
  });

  describe("request", () => {
    it("makes a GET request with the correct URL and headers", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "1", name: "Test" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      const result = await api.get("/api/products/1");

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe(`${BASE_URL}/api/products/1`);
      expect(init.method).toBe("GET");
      expect(init.headers.get("Authorization")).toBeNull();
      expect(result).toEqual({ id: "1", name: "Test" });
    });

    it("includes Authorization header when access token is present", async () => {
      vi.mocked(tokenStore.getAccess).mockReturnValue("test-access-token");
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await request("/api/cart", { auth: true });

      const [, init] = mockFetch.mock.calls[0];
      expect(init.headers.get("Authorization")).toBe("Bearer test-access-token");
    });

    it("does not include Authorization header when auth is false", async () => {
      vi.mocked(tokenStore.getAccess).mockReturnValue("test-access-token");
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await request("/api/auth/login", { auth: false });

      const [, init] = mockFetch.mock.calls[0];
      expect(init.headers.get("Authorization")).toBeNull();
    });

    it("throws ApiError on non-ok response", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await expect(request("/api/products/999")).rejects.toBeInstanceOf(ApiError);
    });

    it("ApiError contains status and detail message", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Product not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }),
      );

      try {
        await request("/api/products/999");
        throw new Error("should have thrown");
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        const err = e as ApiError;
        expect(err.status).toBe(404);
        expect(err.message).toBe("Product not found");
        expect(err.body).toEqual({ detail: "Product not found" });
      }
    });

    it("falls back to statusText when no JSON body", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response("Server Error", { status: 500, statusText: "Server Error" }),
      );

      try {
        await request("/api/products");
        throw new Error("should have thrown");
      } catch (e) {
        const err = e as ApiError;
        expect(err.status).toBe(500);
        expect(err.message).toBe("Server Error");
      }
    });

    it("returns undefined for 204 responses", async () => {
      mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

      const result = await request<void>("/api/auth/logout");
      expect(result).toBeUndefined();
    });

    it("serializes body as JSON for POST requests", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ created: true }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await api.post("/api/cart/add", { product_id: "p1", quantity: 2 });

      const [, init] = mockFetch.mock.calls[0];
      expect(init.method).toBe("POST");
      expect(init.body).toBe(JSON.stringify({ product_id: "p1", quantity: 2 }));
      expect(init.headers.get("Content-Type")).toBe("application/json");
    });

    it("appends query parameters to the URL", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await api.get("/api/products", {
        query: { q: "shoes", page: 2, limit: 10 },
      });

      const [url] = mockFetch.mock.calls[0];
      expect(url).toContain("q=shoes");
      expect(url).toContain("page=2");
      expect(url).toContain("limit=10");
    });

    it("skips empty/null/undefined query parameters", async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

      await api.get("/api/products", {
        query: { q: "", page: undefined, brand_id: null },
      });

      const [url] = mockFetch.mock.calls[0];
      expect(url).not.toContain("q=");
      expect(url).not.toContain("page=");
      expect(url).not.toContain("brand_id=");
    });
  });
});

describe("refreshAccessToken", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.clearAllMocks();
    vi.mocked(tokenStore.getRefresh).mockReturnValue("valid-refresh");
  });

  it("preserves tokens on AbortError", async () => {
    const abortErr = new DOMException("Aborted", "AbortError");
    mockFetch.mockRejectedValueOnce(abortErr);

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(tokenStore.clear).not.toHaveBeenCalled();
  });

  it("preserves tokens on transient network failure", async () => {
    mockFetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(tokenStore.clear).not.toHaveBeenCalled();
  });

  it("preserves tokens on non-401/403 server failure (500)", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Server Error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(tokenStore.clear).not.toHaveBeenCalled();
  });

  it("clears tokens on genuine 401 refresh rejection", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Invalid refresh token" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(tokenStore.clear).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent refresh calls into a single fetch (single-flight)", async () => {
    let resolveFetch!: (res: Response) => void;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const p1 = refreshAccessToken();
    const p2 = refreshAccessToken();

    resolveFetch(
      new Response(
        JSON.stringify({ access_token: "fresh-access", refresh_token: "fresh-refresh" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const [t1, t2] = await Promise.all([p1, p2]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(t1).toBe("fresh-access");
    expect(t2).toBe("fresh-access");
    expect(tokenStore.setAccess).toHaveBeenCalledWith("fresh-access");
    expect(tokenStore.setRefresh).toHaveBeenCalledWith("fresh-refresh");
  });
});

describe("BASE_URL", () => {
  it("defaults to http://localhost:8000", () => {
    expect(BASE_URL).toBe("http://localhost:8000");
  });
});
