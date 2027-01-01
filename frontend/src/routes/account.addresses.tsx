import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { AddressBookView } from "@/components/account/AddressBookView";

export const Route = createFileRoute("/account/addresses")({
  component: () => (
    <RequireAuth roles={["customer", "seller"]}>
      <AddressBookView />
    </RequireAuth>
  ),
});
