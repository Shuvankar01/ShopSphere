import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  FileText,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { ordersApi } from "@/lib/api/orders";
import { returnsApi } from "@/lib/api/returns";
import { productsApi } from "@/lib/api/products";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import type { OrderStatus } from "@/lib/types";

export const Route = createFileRoute("/orders_/$id")({
  component: () => (
    <RequireAuth>
      <OrderDetail />
    </RequireAuth>
  ),
});

const statusLabel = (s: string) => s.replace(/_/g, " ");

const statusColor: Record<string, string> = {
  pending: "bg-accent/15 text-accent-foreground",
  confirmed: "bg-primary/15 text-primary",
  processing: "bg-primary/15 text-primary",
  packed: "bg-primary/15 text-primary",
  shipped: "bg-accent/15 text-accent-foreground",
  out_for_delivery: "bg-accent/15 text-accent-foreground",
  delivered: "bg-success/15 text-success-foreground",
  cancelled: "bg-destructive/15 text-destructive-foreground",
  return_requested: "bg-accent/15 text-accent-foreground",
  return_approved: "bg-primary/15 text-primary-foreground",
  return_rejected: "bg-destructive/15 text-destructive-foreground",
  return_picked_up: "bg-accent/15 text-accent-foreground",
  returned: "bg-accent/15 text-accent-foreground",
  refunded: "bg-success/15 text-success-foreground",
};

const FULFILLMENT = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
];

const CANCELLABLE: OrderStatus[] = ["pending", "confirmed", "processing", "packed"];

const RETURN_WINDOW_DAYS = 7;

const isReturnStatus = (s: string) => s.startsWith("return") || s === "refunded";

const CANCELLATION_REASONS: { value: string; label: string }[] = [
  { value: "change_of_mind", label: "Ordered by mistake / changed my mind" },
  { value: "better_price", label: "Found a better price elsewhere" },
  { value: "late_delivery", label: "Expected delivery is too late" },
  { value: "wrong_item", label: "Incorrect product, specification, or size selected" },
  { value: "duplicate", label: "Duplicate order" },
  { value: "other", label: "Other" },
];

const RETURN_REASONS = [
  "Damaged or defective product",
  "Wrong item received",
  "Product not as described",
  "Missing parts or accessories",
  "Changed my mind",
  "Other",
] as const;

function OrderDetail() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const order = useQuery({ queryKey: ["order", id], queryFn: () => ordersApi.get(id) });
  const returns = useQuery({
    queryKey: ["returns", "mine"],
    queryFn: () => returnsApi.listMine(),
  });

  const [cancelOpen, setCancelOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelExplanation, setCancelExplanation] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [returnDescription, setReturnDescription] = useState("");
  const [returnImages, setReturnImages] = useState<string[]>([]);
  const [returnQty, setReturnQty] = useState<Record<string, number>>({});
  const [uploading, setUploading] = useState(false);

  const o = order.data;
  const activeReturn = returns.data?.find((r) => r.order_id === id) ?? null;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["order", id] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    queryClient.invalidateQueries({ queryKey: ["returns", "mine"] });
  };

  const cancelOrder = useMutation({
    mutationFn: ({ reason, explanation }: { reason: string; explanation?: string }) =>
      ordersApi.cancel(id, reason, explanation),
    onSuccess: () => {
      toast.success("Order cancelled");
      setCancelOpen(false);
      setCancelReason("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Could not cancel the order"),
  });

  const createReturn = useMutation({
    mutationFn: () => {
      if (!o) throw new Error("Order not loaded");
      const items = o.items
        .map((i) => ({ order_item_id: i.id, quantity: returnQty[i.id] ?? 0 }))
        .filter((i) => i.quantity > 0);
      if (items.length === 0) throw new Error("Select at least one item to return");
      return returnsApi.create({
        order_id: o.id,
        reason: returnReason.trim(),
        description: returnDescription.trim() || undefined,
        images: returnImages,
        items,
      });
    },
    onSuccess: () => {
      toast.success("Return requested");
      setReturnOpen(false);
      setReturnReason("");
      setReturnDescription("");
      setReturnImages([]);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Could not request a return"),
  });

  if (order.isLoading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-4 py-10">
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </AppShell>
    );
  }
  if (!o) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <h1 className="text-2xl font-semibold">Order not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This order may not exist or you may not have permission to view it.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link to="/orders">
              <Button variant="outline" className="min-h-[44px]">
                Back to My Orders
              </Button>
            </Link>
            {order.isError && (
              <Button onClick={() => order.refetch()} className="min-h-[44px]">
                Retry
              </Button>
            )}
          </div>
        </div>
      </AppShell>
    );
  }

  const expected = o.expected_delivery_date ? new Date(o.expected_delivery_date) : null;
  const isDelayed =
    !!expected &&
    !o.delivered_at &&
    !o.cancelled_at &&
    !isReturnStatus(o.order_status) &&
    o.order_status !== "delivered" &&
    expected.getTime() < Date.now();

  const deliveredDate = o.delivered_at ? new Date(o.delivered_at) : null;
  const withinReturnWindow =
    !!deliveredDate &&
    Date.now() - deliveredDate.getTime() <= RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const canReturn = o.order_status === "delivered" && withinReturnWindow && !activeReturn;

  const reached = new Set(o.status_history.map((h) => h.to_status));
  const currentIndex = FULFILLMENT.indexOf(o.order_status);
  const upcoming =
    isReturnStatus(o.order_status) || o.order_status === "cancelled"
      ? []
      : FULFILLMENT.slice(currentIndex + 1).filter((s) => !reached.has(s));

  const uploadImage = async (file: File) => {
    if (!o.items[0]) return;
    setUploading(true);
    try {
      const url = await productsApi.uploadReviewImage(o.items[0].product_id, file);
      setReturnImages((prev) => [...prev, url]);
      toast.success("Image attached");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not upload the image");
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl overflow-x-clip px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="mb-4">
          <Link
            to="/orders"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to My Orders</span>
          </Link>
        </div>
        {/* Order Confirmation Banner */}
        <div className="mb-6 rounded-xl border border-secondary/40 bg-secondary/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-secondary/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Order Confirmed</h2>
              <p className="text-xs text-muted-foreground">
                Thank you! Your demo purchase has been processed and recorded in the system.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="border-secondary/50 text-secondary text-xs">
            Demo Marketplace
          </Badge>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-semibold">Order #{o.id.slice(0, 8)}</h1>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  navigator.clipboard.writeText(o.id);
                  toast.success("Full Order ID copied to clipboard");
                }}
                title="Copy Full Order ID"
              >
                <Copy className="h-3.5 w-3.5 mr-1" />
                <span className="font-mono text-[11px]">Copy ID</span>
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Placed on {formatDateTime(o.created_at)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Badge className={statusColor[o.order_status]}>{statusLabel(o.order_status)}</Badge>
            <Badge variant="outline">Simulated Payment: {statusLabel(o.payment_status)}</Badge>
            <span className="text-[11px] text-muted-foreground text-right">
              Simulated transaction — no bank account was charged.
            </span>
          </div>
        </div>

        {isDelayed && (
          <div className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300">
              <Clock className="h-4 w-4" /> Delivery is taking longer than estimated
            </div>
            <p className="mt-1 text-muted-foreground">
              The estimate was {formatDate(o.expected_delivery_date!)}. Your order has not been
              marked delivered — the status below is the latest backend update.
            </p>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="min-w-0 rounded-2xl border border-border/60 bg-card p-4 sm:p-6">
            <h2 className="font-display text-lg font-semibold">Items</h2>
            <ul className="mt-4 divide-y divide-border/60">
              {o.items.map((i) => (
                <li
                  key={i.id}
                  className="flex flex-wrap items-start gap-3 py-3 sm:flex-nowrap sm:items-center sm:gap-4"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {i.image_url ? (
                      <img
                        src={resolveImageUrl(i.image_url)}
                        alt={i.product_name}
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-medium">{i.product_name}</div>
                    {i.variant_name && (
                      <div className="break-words text-xs text-muted-foreground font-medium">
                        Option: {i.variant_name} {i.variant_sku ? `· SKU: ${i.variant_sku}` : ""}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      Qty {i.quantity} · {formatCurrency(i.price)} each
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {formatCurrency(i.price * i.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatCurrency(o.subtotal)}</span>
              </div>
              {o.discount_amount > 0 && (
                <div className="flex justify-between text-accent">
                  <span>Coupon discount</span>
                  <span>−{formatCurrency(o.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>Estimated Tax</span>
                <span>{formatCurrency(o.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Shipping</span>
                <span>{formatCurrency(o.shipping_cost)}</span>
              </div>
              <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-4">
                <Link
                  to="/orders/$id/receipt"
                  params={{ id: o.id }}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full"
                >
                  <Button variant="outline" size="sm" className="w-full min-h-[40px] text-xs">
                    <FileText className="mr-1.5 h-3.5 w-3.5" /> View Demo Order Receipt
                  </Button>
                </Link>
              </div>

              <div className="flex justify-between border-t border-border/60 pt-2 text-base font-semibold">
                <span>Total</span>
                <span>{formatCurrency(o.total_amount)}</span>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground text-right">
                Simulated transaction · No real funds charged
              </p>
            </div>
          </section>

          <div className="min-w-0 space-y-6">
            <section className="min-w-0 rounded-2xl border border-border/60 bg-card p-4 sm:p-6">
              <h2 className="font-display text-lg font-semibold">Delivery</h2>
              <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="whitespace-pre-line break-words min-w-0">
                  {o.shipping_address}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>
                  {o.delivered_at
                    ? `Delivered ${formatDate(o.delivered_at)}`
                    : o.expected_delivery_date
                      ? `Expected by ${formatDate(o.expected_delivery_date)}`
                      : "Estimate unavailable"}
                </span>
              </div>
              {o.tracking_number && (
                <div className="mt-3 flex items-center gap-2 text-sm">
                  <Truck className="h-4 w-4 text-muted-foreground" />
                  <span className="font-mono text-xs">{o.tracking_number}</span>
                </div>
              )}
              <p className="mt-4 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                Tracking is a ShopSphere demo simulation with mock logistics events. It is not
                connected to a real courier and is not live GPS.
              </p>
            </section>

            {o.cancelled_at && (
              <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <XCircle className="h-5 w-5 text-destructive" /> Cancelled
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {formatDateTime(o.cancelled_at)}
                </p>
                {o.cancellation_reason && (
                  <p className="mt-1 text-sm">Reason: {o.cancellation_reason}</p>
                )}
              </section>
            )}

            {activeReturn && (
              <section className="rounded-2xl border border-border/60 bg-card p-6">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <RotateCcw className="h-5 w-5" /> Return
                </h2>
                <p className="mt-2 text-sm">
                  Status: <span className="font-medium">{statusLabel(activeReturn.status)}</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{activeReturn.reason}</p>
                {activeReturn.refund_status && (
                  <p className="mt-2 text-sm">
                    DEMO refund:{" "}
                    <span className="font-medium">{statusLabel(activeReturn.refund_status)}</span>
                    {activeReturn.refund_amount != null &&
                      ` · ${formatCurrency(activeReturn.refund_amount)}`}
                  </p>
                )}
              </section>
            )}

            {canReturn && (
              <Button variant="outline" className="w-full" onClick={() => setReturnOpen(true)}>
                <RotateCcw className="mr-2 h-4 w-4" /> Request a return
              </Button>
            )}

            {CANCELLABLE.includes(o.order_status) && (
              <Button
                variant="outline"
                className="w-full text-destructive"
                onClick={() => setCancelOpen(true)}
              >
                <XCircle className="mr-2 h-4 w-4" /> Cancel order
              </Button>
            )}
          </div>
        </div>

        <section className="mt-6 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="font-display text-lg font-semibold">Tracking timeline</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Persisted backend events. Future steps are shown as upcoming, never as completed.
          </p>
          <ol className="mt-5 space-y-0">
            {o.status_history.map((event, index) => {
              const isCurrent = index === o.status_history.length - 1;
              return (
                <li key={`${event.to_status}-${event.created_at}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    {isCurrent ? (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                    )}
                    {index < o.status_history.length - 1 && (
                      <span className="my-1 w-px flex-1 bg-border" />
                    )}
                  </div>
                  <div className="pb-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={isCurrent ? "font-semibold" : "font-medium"}>
                        {statusLabel(event.to_status)}
                      </span>
                      {isCurrent && <Badge variant="outline">Current</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(event.created_at)}
                    </div>
                    {(event.description || event.note) && (
                      <p className="mt-1 text-sm text-muted-foreground">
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
              );
            })}
            {upcoming.map((status) => (
              <li key={status} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground">
                    <Circle className="h-3 w-3" />
                  </span>
                </div>
                <div className="pb-5">
                  <span className="text-sm text-muted-foreground">{statusLabel(status)}</span>
                  <p className="text-xs text-muted-foreground">Upcoming</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this order?</DialogTitle>
            <DialogDescription>
              Cancelling releases reserved stock and, for paid orders, issues a DEMO refund. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label htmlFor="cancel-reason">Reason (required)</Label>
            <div className="space-y-2">
              {CANCELLATION_REASONS.map((r) => (
                <div key={r.value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="cancel-reason"
                    value={r.value}
                    checked={cancelReason === r.value}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="h-4 w-4 text-accent"
                  />
                  <label className="text-sm cursor-pointer">{r.label}</label>
                </div>
              ))}
              {cancelReason === "other" && (
                <div className="mt-2">
                  <Label htmlFor="cancel-explanation">Please explain</Label>
                  <Input
                    id="cancel-explanation"
                    value={cancelExplanation}
                    onChange={(e) => setCancelExplanation(e.target.value)}
                    placeholder="Please provide more details"
                    className="h-10 w-full"
                  />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep order
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                cancelOrder.mutate({
                  reason: cancelReason,
                  explanation: cancelExplanation || undefined,
                });
              }}
              disabled={cancelOrder.isPending || !cancelReason}
            >
              {cancelOrder.isPending ? "Cancelling…" : "Confirm cancellation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Request a return</DialogTitle>
            <DialogDescription>
              Demo returns are accepted within {RETURN_WINDOW_DAYS} days of delivery. Refunds are
              mock-only.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Items to return</Label>
              {o.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {item.product_name}{" "}
                    <span className="text-muted-foreground">(max {item.quantity})</span>
                  </span>
                  <Input
                    type="number"
                    min={0}
                    max={item.quantity}
                    className="w-20"
                    value={returnQty[item.id] ?? 0}
                    onChange={(e) =>
                      setReturnQty((prev) => ({
                        ...prev,
                        [item.id]: Math.max(
                          0,
                          Math.min(item.quantity, Number(e.target.value) || 0),
                        ),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="return-reason">Reason</Label>
              <div className="space-y-2">
                {RETURN_REASONS.map((r) => (
                  <div key={r} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="return-reason"
                      value={r}
                      checked={
                        returnReason === r ||
                        (r === "Other" &&
                          !(RETURN_REASONS as readonly string[]).includes(returnReason) &&
                          returnReason !== "")
                      }
                      onChange={() => {
                        if (r === "Other") {
                          setReturnReason("Other: ");
                        } else {
                          setReturnReason(r);
                        }
                      }}
                      className="h-4 w-4 text-accent"
                    />
                    <label className="text-sm cursor-pointer">{r}</label>
                  </div>
                ))}
                {(returnReason.startsWith("Other") ||
                  (!(RETURN_REASONS as readonly string[]).includes(returnReason) &&
                    returnReason !== "")) && (
                  <Input
                    id="return-reason-other"
                    value={
                      returnReason.startsWith("Other: ")
                        ? returnReason.slice(7)
                        : returnReason === "Other"
                          ? ""
                          : returnReason
                    }
                    onChange={(e) => setReturnReason(`Other: ${e.target.value}`)}
                    placeholder="Please specify reason"
                    maxLength={500}
                    className="mt-1"
                  />
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="return-description">Details (optional)</Label>
              <Textarea
                id="return-description"
                value={returnDescription}
                onChange={(e) => setReturnDescription(e.target.value)}
                maxLength={2000}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="return-image">Photos (optional)</Label>
              <Input
                id="return-image"
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadImage(file);
                  e.currentTarget.value = "";
                }}
              />
              {returnImages.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {returnImages.length} image(s) attached
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReturnOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => createReturn.mutate()}
              disabled={createReturn.isPending || returnReason.trim().length < 5}
            >
              {createReturn.isPending ? "Submitting…" : "Submit return request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
