import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";

/**
 * Private admin layout for `/control-center`.
 *
 * This layout is required so the index screen and every child screen are
 * nested under the same `/control-center` path. Every admin API additionally
 * enforces `role === "admin"` on the backend; this guard only controls the UI.
 */
export const Route = createFileRoute("/control-center")({
  component: () => (
    <RequireAuth roles={["admin"]}>
      <Outlet />
    </RequireAuth>
  ),
});
