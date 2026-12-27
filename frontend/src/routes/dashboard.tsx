import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { AccountDashboardView } from "@/components/account/AccountDashboardView";

export const Route = createFileRoute("/dashboard")({
  component: () => (
    <RequireAuth roles={["customer", "seller"]}>
      <AccountDashboardView />
    </RequireAuth>
  ),
});
