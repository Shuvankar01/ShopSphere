import { createFileRoute } from "@tanstack/react-router";
import { CompareView } from "@/components/products/CompareView";

export const Route = createFileRoute("/compare")({
  component: CompareView,
});
