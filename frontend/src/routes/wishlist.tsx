import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { WishlistView } from "@/components/account/WishlistView";

export const Route = createFileRoute("/wishlist")({
  component: () => (
    <RequireAuth>
      <WishlistView />
    </RequireAuth>
  ),
});
