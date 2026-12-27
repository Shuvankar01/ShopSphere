import { createFileRoute, Navigate } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";

/**
 * Guarded `/admin` alias redirecting strictly to `/control-center`.
 * Non-admin and logged-out users are blocked by RequireAuth and backend RBAC.
 */
export const Route = createFileRoute("/admin")({
  component: () => (
    <RequireAuth roles={["admin"]}>
      <Navigate to="/control-center" replace />
    </RequireAuth>
  ),
});
