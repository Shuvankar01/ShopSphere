import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { RequireAuth } from "@/lib/auth/RequireAuth";

/**
 * Private admin layout for `/control-center`.
 *
 * Every admin screen is nested under this route, so authentication and the
 * admin-only shell are resolved once. The dedicated shell has no storefront
 * search, cart, wishlist, seller navigation or customer footer.
 *
 * This guard is a UX boundary only: every admin API additionally enforces
 * `role === "admin"` on the backend.
 */
export const Route = createFileRoute("/control-center")({
  component: () => (
    <RequireAuth roles={["admin"]}>
      <AdminLayout>
        <Outlet />
      </AdminLayout>
    </RequireAuth>
  ),
});
