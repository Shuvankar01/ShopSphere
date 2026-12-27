import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { NotificationsView } from "@/components/account/NotificationsView";

export const Route = createFileRoute("/notifications")({
  component: () => (
    <RequireAuth>
      <NotificationsView />
    </RequireAuth>
  ),
});
