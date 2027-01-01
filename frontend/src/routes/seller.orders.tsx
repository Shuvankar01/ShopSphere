import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowRight, FileText, MapPin, Package, Truck, User, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { SellerShell } from "@/components/layout/SellerShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { sellerOrdersApi } from "@/lib/api/orders";
import { sellerPickupAddressesApi } from "@/lib/api/sellerPickupAddresses";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { OrderStatus, SellerOrder } from "@/lib/types";

function parsePickupSnapshot(
  raw?: string | null,
): { label?: string; city?: string; line1?: string; postal_code?: string } | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/seller/orders")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerOrders />
    </RequireAuth>
  ),
});

const statusColor: Record<string, string> = {
  pending: "bg-accent/15 text-accent-foreground",
  confirmed: "bg-primary/15 text-primary",
  processing: "bg-primary/15 text-primary",
  packed: "bg-primary/15 text-primary",
  shipped: "bg-accent/15 text-accent-foreground",
  out_for_delivery: "bg-accent/15 text-accent-foreground",
  delivered: "bg-success/15 text-success-foreground",
  cancelled: "bg-destructive/15 text-destructive",
  return_requested: "bg-accent/15 text-accent-foreground",
  return_approved: "bg-primary/15 text-primary",
  return_rejected: "bg-destructive/15 text-destructive",
  return_picked_up: "bg-accent/15 text-accent-foreground",
  returned: "bg-accent/15 text-accent-foreground",
  refunded: "bg-success/15 text-success-foreground",
};

const label = (s: string) => s.replace(/_/g, " ");

/** Sellers may only advance their own single-seller orders through these steps. */
function sellerNextStatuses(order: SellerOrder): OrderStatus[] {
  switch (order.order_status) {
    case "pending":
      return order.payment_status === "paid" ? ["confirmed"] : [];
    case "confirmed":
      return ["processing"];
    case "processing":
      return ["packed"];
    case "packed":
      return ["shipped"];
    default:
      return [];
  }
}

const FILTERS = [
  { value: "active", label: "Needs action" },
  { value: "all", label: "All orders" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
] as const;

function SellerOrders() {
  const queryClient = useQueryClient();
  const orders = useQuery({ queryKey: ["seller-orders"], queryFn: () => sellerOrdersApi.list() });
  const pickupAddresses = useQuery({
    queryKey: ["seller-pickup-addresses"],
    queryFn: () => sellerPickupAddressesApi.list(),
  });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("active");
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [selectedPickup, setSelectedPickup] = useState<Record<string, string>>({});

  const defaultPickupId = useMemo(
    () =>
      pickupAddresses.data?.find((a) => a.is_default)?.id ?? pickupAddresses.data?.[0]?.id ?? "",
    [pickupAddresses.data],
  );

  const updateStatus = useMutation({
    mutationFn: ({
      id,
      status,
      tracking_number,
      pickup_address_id,
    }: {
      id: string;
      status: OrderStatus;
      tracking_number?: string;
      pickup_address_id?: string;
    }) => sellerOrdersApi.updateStatus(id, status, undefined, tracking_number, pickup_address_id),
    onSuccess: (updated) => {
      toast.success(`Order moved to ${label(updated.order_status)}`);
      queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
      queryClient.invalidateQueries({ queryKey: ["seller-inventory"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not update the order"),
  });

  const visible = useMemo(() => {
    const list = orders.data ?? [];
    if (filter === "all") return list;
    if (filter === "active") return list.filter((o) => sellerNextStatuses(o).length > 0);
    return list.filter((o) => o.order_status === filter);
  }, [orders.data, filter]);

  return (
    <SellerShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold">Seller orders</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Only orders containing your products are shown. Payment, cancellation and delivery are
              handled by ShopSphere support.
            </p>
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {orders.isLoading ? (
          <Skeleton className="mt-8 h-56 w-full rounded-2xl" />
        ) : !visible.length ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-muted/20 p-12 text-center">
            <Package className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-muted-foreground">
              {orders.data?.length
                ? "No orders match this filter."
                : "No orders contain your products yet."}
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {visible.map((o) => {
              const next = sellerNextStatuses(o);
              return (
                <div key={o.id} className="rounded-2xl border border-border/60 bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs text-muted-foreground">
                        #{o.id.slice(0, 8)}
                      </div>
                      <div className="mt-1 text-sm text-muted-foreground">
                        Placed {formatDateTime(o.created_at)}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <User className="h-3.5 w-3.5" />
                        {o.customer_name || "Customer"}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge className={statusColor[o.order_status] ?? ""}>
                        {label(o.order_status)}
                      </Badge>
                      <Badge variant="outline">Payment: {label(o.payment_status)}</Badge>
                    </div>
                  </div>

                  <ul className="mt-4 divide-y divide-border/60 border-y border-border/60">
                    {o.items.map((item) => {
                      const img = resolveImageUrl(item.image_url);
                      return (
                        <li key={item.id} className="flex items-center gap-3 py-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                            {img ? (
                              <img
                                src={img}
                                alt={item.product_name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{item.product_name}</div>
                            <div className="text-xs text-muted-foreground">
                              Qty {item.quantity} · {formatCurrency(item.price)} each
                            </div>
                          </div>
                          <span className="text-sm font-medium">
                            {formatCurrency(item.price * item.quantity)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="line-clamp-1">{o.shipping_address}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        {o.tracking_number ? (
                          <span className="font-mono text-xs">{o.tracking_number}</span>
                        ) : o.expected_delivery_date ? (
                          <span>Expected by {formatDate(o.expected_delivery_date)}</span>
                        ) : (
                          <span>No shipment yet</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        to="/orders/$id/receipt"
                        params={{ id: o.id }}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                          <FileText className="h-3.5 w-3.5" /> Receipt
                        </Button>
                      </Link>
                      <span className="text-sm text-muted-foreground">Your items</span>
                      <span className="text-lg font-semibold">
                        {formatCurrency(o.seller_subtotal)}
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const snap = parsePickupSnapshot(o.pickup_address_snapshot);
                    if (!snap) return null;
                    return (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        <Warehouse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="break-words">
                          <strong className="text-foreground">Pickup location snapshot:</strong>{" "}
                          {[snap.label, snap.line1, snap.city, snap.postal_code]
                            .filter(Boolean)
                            .join(" · ")}{" "}
                          <span className="opacity-75">
                            (Saved fulfilment location — no live courier booked)
                          </span>
                        </span>
                      </div>
                    );
                  })()}

                  {next.length > 0 && (
                    <div className="mt-4 space-y-3 border-t border-border/60 pt-4">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <label
                          htmlFor={`pickup-${o.id}`}
                          className="text-xs text-muted-foreground whitespace-nowrap"
                        >
                          Pickup / Dispatch Location:
                        </label>
                        {(pickupAddresses.data?.length ?? 0) > 0 ? (
                          <Select
                            value={selectedPickup[o.id] || o.pickup_address_id || defaultPickupId}
                            onValueChange={(val) =>
                              setSelectedPickup((prev) => ({ ...prev, [o.id]: val }))
                            }
                          >
                            <SelectTrigger id={`pickup-${o.id}`} className="h-8 max-w-sm text-xs">
                              <SelectValue placeholder="Choose pickup location" />
                            </SelectTrigger>
                            <SelectContent>
                              {(pickupAddresses.data ?? []).map((addr) => (
                                <SelectItem key={addr.id} value={addr.id}>
                                  {addr.label} — {addr.city} ({addr.postal_code})
                                  {addr.is_default ? " [Default]" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Link
                            to="/seller/addresses"
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            Add a pickup location in Pickup Addresses →
                          </Link>
                        )}
                      </div>
                      {next.includes("shipped") && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <label
                            htmlFor={`tracking-${o.id}`}
                            className="text-xs text-muted-foreground whitespace-nowrap"
                          >
                            Custom Tracking # (optional):
                          </label>
                          <input
                            id={`tracking-${o.id}`}
                            type="text"
                            placeholder="e.g. TRK-DEMO-987654"
                            value={trackingInputs[o.id] || ""}
                            onChange={(e) =>
                              setTrackingInputs((prev) => ({ ...prev, [o.id]: e.target.value }))
                            }
                            className="h-8 max-w-xs rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span className="mr-auto text-xs text-muted-foreground">
                          Demo fulfillment — tracking is recorded & simulated by ShopSphere.
                        </span>
                        {next.map((status) => (
                          <Button
                            key={status}
                            size="sm"
                            onClick={() =>
                              updateStatus.mutate({
                                id: o.id,
                                status,
                                tracking_number:
                                  status === "shipped" ? trackingInputs[o.id]?.trim() : undefined,
                                pickup_address_id:
                                  selectedPickup[o.id] ||
                                  o.pickup_address_id ||
                                  defaultPickupId ||
                                  undefined,
                              })
                            }
                            disabled={updateStatus.isPending}
                          >
                            Mark {label(status)} <ArrowRight className="ml-1.5 h-4 w-4" />
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </SellerShell>
  );
}
