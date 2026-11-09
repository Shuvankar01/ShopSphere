import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, MapPin, Package, RotateCcw, Truck, User, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import { adminReturnsApi } from "@/lib/api/returns";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { OrderStatus } from "@/lib/types";

export const Route = createFileRoute("/control-center/orders_/$id")({
  component: AdminOrderDetail,
});

const label = (s: string) => s.replace(/_/g, " ");

const NEXT_STATUSES: Partial<Record<OrderStatus, OrderStatus[]>> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
};

function AdminOrderDetail() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const order = useQuery({ queryKey: ["admin-order", id], queryFn: () => adminApi.order(id) });
  const returns = useQuery({
    queryKey: ["admin-returns", id],
    queryFn: () => adminReturnsApi.list(id),
  });

  const updateStatus = useMutation({
    mutationFn: (status: OrderStatus) => adminApi.updateOrderStatus(id, status),
    onSuccess: (updated) => {
      toast.success(`Order moved to ${label(updated.order_status)}`);
      queryClient.invalidateQueries({ queryKey: ["admin-order", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not update the order"),
  });

  const o = order.data;

  if (order.isLoading) {
    return (
      <div className="mx-auto max-w-5xl py-4">
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  if (!o) {
    return (
      <div className="mx-auto max-w-3xl py-20 text-center">
        <h1 className="text-2xl font-semibold">Order not found</h1>
        <Link to="/control-center/orders" className="mt-4 inline-block text-accent">
          Back to all orders
        </Link>
      </div>
    );
  }

  const next = NEXT_STATUSES[o.order_status] ?? [];
  const sellerIds = Array.from(new Set(o.items.map((i) => i.product_id)));

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/control-center/orders" className="text-sm text-muted-foreground">
        ← All orders
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-muted-foreground">Order</p>
          <h1 className="font-mono text-2xl font-semibold">#{o.id}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Placed {formatDateTime(o.created_at)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge variant="outline" className="capitalize">
            {label(o.order_status)}
          </Badge>
          <Badge variant="outline">Payment: {label(o.payment_status)}</Badge>
          <Badge variant="outline">Shipment: {label(o.shipment_status)}</Badge>
        </div>
      </div>

      {next.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card p-4">
          <span className="mr-auto text-sm text-muted-foreground">
            Admin fulfillment controls. Returns are moderated on the returns page.
          </span>
          {next.map((status) => (
            <Button
              key={status}
              size="sm"
              variant={status === "cancelled" ? "destructive" : "default"}
              onClick={() => updateStatus.mutate(status)}
              disabled={updateStatus.isPending}
            >
              {status === "cancelled" ? (
                <XCircle className="mr-1.5 h-4 w-4" />
              ) : (
                <ArrowRight className="mr-1.5 h-4 w-4" />
              )}
              Mark {label(status)}
            </Button>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-border/60 bg-card p-6">
            <h2 className="font-display text-lg font-semibold">Items & price snapshot</h2>
            <ul className="mt-4 divide-y divide-border/60">
              {o.items.map((i) => {
                const img = resolveImageUrl(i.image_url);
                return (
                  <li key={i.id} className="flex items-center gap-3 py-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {img ? (
                        <img
                          src={img}
                          alt={i.product_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Package className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{i.product_name}</div>
                      <div className="text-xs text-muted-foreground">
                        Unit {formatCurrency(i.price)} · Qty {i.quantity} · product{" "}
                        <span className="font-mono">{i.product_id.slice(0, 8)}</span>
                      </div>
                    </div>
                    <span className="text-sm font-medium">
                      {formatCurrency(i.price * i.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-border/60 pt-4 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>Subtotal</dt>
                <dd>{formatCurrency(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Coupon discount</dt>
                <dd>−{formatCurrency(o.discount_amount)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Tax</dt>
                <dd>{formatCurrency(o.tax_amount)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Shipping</dt>
                <dd>{formatCurrency(o.shipping_cost)}</dd>
              </div>
              <div className="flex justify-between border-t border-border/60 pt-2 font-semibold">
                <dt>Total</dt>
                <dd>{formatCurrency(o.total_amount)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Amounts are the immutable checkout snapshot. Product ids:{" "}
              <span className="font-mono">{sellerIds.length}</span> distinct line items.
            </p>
          </section>

          <section className="rounded-2xl border border-border/60 bg-card p-6">
            <h2 className="font-display text-lg font-semibold">Status timeline</h2>
            <ol className="mt-4 space-y-4">
              {o.status_history.map((event) => (
                <li key={`${event.to_status}-${event.created_at}`} className="flex gap-3">
                  <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                  <div>
                    <div className="text-sm font-medium capitalize">{label(event.to_status)}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(event.created_at)}
                    </div>
                    {(event.description || event.note) && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {event.description || event.note}
                      </p>
                    )}
                    {event.location && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" /> {event.location}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-border/60 bg-card p-6">
            <h2 className="font-display text-lg font-semibold">Customer & shipping</h2>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="font-mono text-xs">{o.user_id}</span>
            </div>
            <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="whitespace-pre-line">{o.shipping_address}</span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Truck className="h-4 w-4 text-muted-foreground" />
              <span className="capitalize">{o.shipping_method}</span>
            </div>
            {o.tracking_number && (
              <div className="mt-2 font-mono text-xs text-muted-foreground">
                {o.tracking_number}
              </div>
            )}
            <div className="mt-3 text-sm text-muted-foreground">
              {o.delivered_at
                ? `Delivered ${formatDateTime(o.delivered_at)}`
                : o.expected_delivery_date
                  ? `Expected by ${formatDate(o.expected_delivery_date)}`
                  : "No estimate"}
            </div>
            {o.cancelled_at && (
              <div className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm">
                <div className="font-medium text-destructive">
                  Cancelled {formatDateTime(o.cancelled_at)}
                </div>
                {o.cancellation_reason && (
                  <div className="mt-1 text-muted-foreground">{o.cancellation_reason}</div>
                )}
              </div>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Demo logistics: tracking events are simulated by ShopSphere, not a real courier.
            </p>
          </section>

          <section className="rounded-2xl border border-border/60 bg-card p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <RotateCcw className="h-5 w-5" /> Returns
            </h2>
            {returns.isLoading ? (
              <Skeleton className="mt-3 h-12 w-full" />
            ) : !returns.data?.length ? (
              <p className="mt-3 text-sm text-muted-foreground">No return requests.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {returns.data.map((r) => (
                  <li key={r.id} className="rounded-lg border border-border/60 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium capitalize">{label(r.status)}</span>
                      {r.refund_status && (
                        <Badge variant="outline">Refund: {label(r.refund_status)}</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-muted-foreground">{r.reason}</p>
                    <Link
                      to="/control-center/returns"
                      className="mt-2 inline-block text-xs text-accent"
                    >
                      Moderate return
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
