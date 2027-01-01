import { createFileRoute } from "@tanstack/react-router";
import { ExecutiveDashboard } from "@/components/admin/ExecutiveDashboard";

export const Route = createFileRoute("/control-center/analytics")({
  component: ExecutiveDashboard,
});
