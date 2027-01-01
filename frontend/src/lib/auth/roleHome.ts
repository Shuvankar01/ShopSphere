import type { Role } from "@/lib/types";

/**
 * Canonical landing page for each role.
 *
 * - Admins live in the private control center.
 * - Sellers land in their seller hub.
 * - Customers land on the account dashboard.
 */
export const ROLE_HOME: Record<Role, string> = {
  customer: "/dashboard",
  seller: "/seller/dashboard",
  admin: "/control-center",
};

export function roleHomePath(role: Role | null | undefined): string {
  return role ? (ROLE_HOME[role] ?? "/dashboard") : "/dashboard";
}

function isInternalPath(path: string): boolean {
  // Only same-origin absolute paths are safe redirect targets. Protocol
  // relative URLs ("//evil.example") and absolute URLs are rejected.
  return path.startsWith("/") && !path.startsWith("//");
}

/**
 * A post-login redirect is only honoured when it stays inside the area that
 * belongs to the authenticated role. This prevents a crafted `?redirect=`
 * value from dropping an admin into the customer dashboard, or a customer
 * into an admin screen.
 */
export function isAllowedPostLoginPath(role: Role, path: string | null | undefined): boolean {
  if (!path || !isInternalPath(path)) return false;
  if (path === "/login" || path === "/register") return false;

  if (role === "admin") {
    return (
      path === "/control-center" ||
      path.startsWith("/control-center/") ||
      path === "/admin" ||
      path.startsWith("/admin/")
    );
  }
  if (role === "seller") {
    return (
      path === "/seller" ||
      path.startsWith("/seller/") ||
      path === "/orders" ||
      path.startsWith("/orders/") ||
      path === "/profile" ||
      path === "/wishlist" ||
      path === "/compare" ||
      path === "/cart" ||
      path === "/checkout" ||
      path === "/account/addresses"
    );
  }
  // Customers may use storefront/customer routes, never admin or seller areas (except /seller/apply).
  if (path === "/seller/apply") return true;
  return (
    !path.startsWith("/control-center") && !path.startsWith("/admin") && !path.startsWith("/seller")
  );
}

/** Resolve the effective post-login destination for the authenticated role. */
export function resolvePostLoginPath(role: Role, requestedRedirect?: string | null): string {
  return isAllowedPostLoginPath(role, requestedRedirect)
    ? (requestedRedirect as string)
    : roleHomePath(role);
}
