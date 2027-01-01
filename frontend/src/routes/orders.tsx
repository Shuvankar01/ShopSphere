import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { OrdersHistoryView } from "@/components/account/OrdersHistoryView";

export const Route = createFileRoute("/orders")({
  component: () => (
    <RequireAuth>
      <OrdersHistoryView />
    </RequireAuth>
  ),
});
