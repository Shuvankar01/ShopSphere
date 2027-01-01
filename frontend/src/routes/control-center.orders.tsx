import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Search, Filter, Clock, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Order, PaginatedOrders, OrderStatus, PaymentStatus } from "@/lib/types";

export const Route = createFileRoute("/control-center/orders")({
  component: AdminOrders,
});

type StatusFilter = "all" | OrderStatus;
type PaymentFilter = "all" | PaymentStatus;

function statusVariant(status: string) {
  switch (status) {
    case "delivered":
      return "outline";
    case "cancelled":
      return "destructive";
    case "shipped":
    case "out_for_delivery":
      return "outline";
    case "returned":
    case "refunded":
      return "outline";
    default:
      return "outline";
  }
}

function paymentVariant(status: string) {
  switch (status) {
    case "paid":
      return "outline";
    case "failed":
    case "refunded":
      return "destructive";
    case "pending":
      return "outline";
    default:
      return "outline";
  }
}

function AdminOrders() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [overrideDialog, setOverrideDialog] = useState<Order | null>(null);
  const [overrideReason, setOverrideReason] = useState("");

  const params = {
    q: search || undefined,
    order_status: statusFilter === "all" ? undefined : statusFilter,
    payment_status: paymentFilter === "all" ? undefined : paymentFilter,
    from_date: fromDate || undefined,
    to_date: toDate || undefined,
    page,
    limit: 24,
  };

  const query = useQuery({
    queryKey: ["admin-orders", params],
    queryFn: () => adminApi.orders(params),
  });

  const data = query.data as PaginatedOrders | undefined;
  const orders: Order[] = data?.items ?? [];
  const total = data?.total ?? 0;

  const updateStatus = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: string; reason?: string }) =>
      adminApi.updateOrderStatus(id, status as Order["order_status"], reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-order"] });
      toast.success("Order status updated");
      setOverrideDialog(null);
      setOverrideReason("");
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      toast.error(e.response?.data?.detail || "Could not update the order");
    },
  });

  const totalPages = Math.ceil(total / 24) || 1;

  const canTransitionTo = (current: string, target: string): boolean => {
    const normal: Record<string, string[]> = {
      pending: ["confirmed", "cancelled"],
      confirmed: ["processing", "cancelled"],
      processing: ["packed", "cancelled"],
      packed: ["shipped", "cancelled"],
      shipped: ["out_for_delivery"],
      out_for_delivery: ["delivered"],
    };
    return normal[current]?.includes(target) ?? false;
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold">Orders</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect all orders across sellers. Search, filter by status/payment/date, and override
            fulfillment state with a recorded reason.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/control-center/returns"
            className="rounded-lg border border-border/60 bg-card px-3 py-1.5 text-sm font-medium hover:border-accent/60 hover:text-accent"
          >
            <Clock className="mr-1.5 h-4 w-4" /> Returns and refunds
          </Link>
          <Button variant="outline" size="sm" onClick={() => setPage(1)}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order ID or customer…"
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as StatusFilter);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Order status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="processing">Processing</SelectItem>
            <SelectItem value="packed">Packed</SelectItem>
            <SelectItem value="shipped">Shipped</SelectItem>
            <SelectItem value="out_for_delivery">Out for Delivery</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
            <SelectItem value="return_requested">Return Requested</SelectItem>
            <SelectItem value="return_approved">Return Approved</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={paymentFilter}
          onValueChange={(v) => {
            setPaymentFilter(v as PaymentFilter);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Payment" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
            <SelectItem value="partially_refunded">Partially Refunded</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="w-32"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="w-32"
          />
        </div>
        <Badge variant="outline">{total} orders</Badge>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border/60 bg-card">
        {query.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : !orders.length ? (
          <div className="p-12 text-center">
            <Filter className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No orders match your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead className="text-left">Customer</TableHead>
                  <TableHead className="text-center">Items</TableHead>
                  <TableHead className="text-center">Order Status</TableHead>
                  <TableHead className="text-center">Payment</TableHead>
                  <TableHead className="text-center">Expected</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Override</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => {
                  const next = canTransitionTo(o.order_status, "cancelled")
                    ? "cancelled"
                    : canTransitionTo(o.order_status, "shipped")
                      ? "shipped"
                      : null;
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs">
                        <Link
                          to="/control-center/orders/$id"
                          params={{ id: o.id }}
                          className="hover:text-accent"
                        >
                          #{o.id.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-left">
                        <div className="font-medium">{o.user_id.slice(0, 8)}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDate(o.created_at)}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">{o.items.length}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={statusVariant(o.order_status)} className="capitalize">
                          {o.order_status.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={paymentVariant(o.payment_status)} className="capitalize">
                          {o.payment_status.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-sm text-muted-foreground">
                        {o.expected_delivery_date ? formatDate(o.expected_delivery_date) : "—"}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(o.total_amount)}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setOverrideDialog(o);
                          }}
                          disabled={
                            o.order_status === "cancelled" ||
                            o.order_status === "refunded" ||
                            o.order_status === "delivered"
                          }
                        >
                          {next ? `Mark ${next.replace(/_/g, " ")}` : "No action"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {total > 0 && (
          <div className="border-t border-border/60 bg-muted/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-muted-foreground">
              Showing {orders.length} of {total} orders
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Prev
              </Button>
              <span className="text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page === totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={!!overrideDialog}
        onOpenChange={(open) => {
          if (!open) {
            setOverrideDialog(null);
            setOverrideReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Override Order Status</DialogTitle>
            <DialogDescription>
              Changing <b>#{overrideDialog?.id.slice(0, 8)}</b> to{" "}
              <code className="font-mono">
                {overrideDialog?.order_status.replace(/_/g, " ")} → cancelled
              </code>
              . A reason is required for this administrative override.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label>Reason (required)</Label>
            <Textarea
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Explain why this override is necessary…"
              className="h-32"
            />
            <p className="text-xs text-muted-foreground">
              This override is audited and the customer plus affected sellers are notified.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setOverrideDialog(null);
                setOverrideReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={updateStatus.isPending || !overrideReason.trim()}
              onClick={() => {
                if (!overrideDialog || !overrideReason.trim()) return;
                updateStatus.mutate({
                  id: overrideDialog.id,
                  status: "cancelled",
                  reason: overrideReason.trim(),
                });
              }}
            >
              {updateStatus.isPending ? "Saving…" : "Confirm Override"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
