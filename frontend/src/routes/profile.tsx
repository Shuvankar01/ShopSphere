import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { ProfileCentreView } from "@/components/account/ProfileCentreView";

export const Route = createFileRoute("/profile")({
  component: () => (
    <RequireAuth>
      <ProfileCentreView />
    </RequireAuth>
  ),
});
