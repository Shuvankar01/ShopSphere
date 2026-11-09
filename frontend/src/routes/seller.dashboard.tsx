import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  ArrowRight,
  Boxes,
  Clock,
  CreditCard,
  Package,
  RotateCcw,
  ShoppingCart,
  Star,
  Tags,
  Truck,
  User,
  UserCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { sellerOrdersApi } from "@/lib/api/orders";
import { formatCurrency, formatDate } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

export const Route = createFileRoute("/seller/dashboard")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerDashboard />
    </RequireAuth>
  ),
});

const label = (s: string) => s.replace(/_/g, " ");

const statusColor: Record<string, string> = {
  pending: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-300",
  confirmed: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  processing: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  packed: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  shipped: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  out_for_delivery: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  delivered: "bg-accent/15 text-accent-foreground",
  cancelled: "bg-destructive/15 text-destructive",
  return_requested: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  return_approved: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  return_rejected: "bg-destructive/15 text-destructive",
  return_picked_up: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  returned: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  refunded: "bg-accent/15 text-accent-foreground",
};

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "muted",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: typeof Boxes;
  tone?: "accent" | "emerald" | "amber" | "rose" | "muted";
}) {
  const TONE_CLASSES: Record<string, string> = {
    accent: "bg-accent/10 text-accent",
    emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    rose: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5">
      <div
        className={cn("flex h-8 w-8 items-center justify-center rounded-lg", TONE_CLASSES[tone])}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SellerDashboard() {
  const queryClient = useQueryClient();

  const orders = useQuery({
    queryKey: ["seller-orders"],
    queryFn: () => sellerOrdersApi.list(),
  });

  const data = orders.data ?? [];

  const metrics = useMemo(() => {
    const totalOrders = data.length;
    const totalUnits = data.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
      0,
    );
    const revenue = data.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.price * i.quantity, 0),
      0,
    );
    const statusCounts: Record<string, number> = {};
    data.forEach((o) => {
      statusCounts[o.order_status] = (statusCounts[o.order_status] || 0) + 1;
    });
    return {
      totalOrders,
      totalUnits,
      revenue,
      pending: statusCounts["pending"] || 0,
      confirmed: statusCounts["confirmed"] || 0,
      processing: statusCounts["processing"] || 0,
      packed: statusCounts["packed"] || 0,
      shipped: statusCounts["shipped"] || 0,
      delivered: statusCounts["delivered"] || 0,
      cancelled: statusCounts["cancelled"] || 0,
      returnRequested: statusCounts["return_requested"] || 0,
    };
  }, [data]);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold">Seller Dashboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your seller performance metrics, computed from persisted order data.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["seller-orders"] })}
          >
            <RotateCcw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Total Orders"
            value={metrics.totalOrders.toLocaleString("en-IN")}
            icon={ShoppingCart}
            tone="accent"
          />
          <KpiCard
            label="Total Units Sold"
            value={metrics.totalUnits.toLocaleString("en-IN")}
            icon={Package}
            tone="muted"
          />
          <KpiCard
            label="Revenue"
            value={formatCurrency(metrics.revenue)}
            icon={Wallet}
            tone="emerald"
          />
          <KpiCard
            label="Delivered"
            value={metrics.delivered.toLocaleString("en-IN")}
            icon={UserCheck}
            tone="emerald"
          />
          <KpiCard
            label="Pending"
            value={metrics.pending.toLocaleString("en-IN")}
            icon={Clock}
            tone="amber"
          />
          <KpiCard
            label="Cancelled"
            value={metrics.cancelled.toLocaleString("en-IN")}
            icon={Star}
            tone="rose"
          />
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-border/60 bg-card">
          {orders.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !data.length ? (
            <div className="p-12 text-center">
              <Package className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                No orders containing your products yet.
              </p>
              <Link to="/seller/products">
                <Button className="mt-5" variant="outline">
                  Go to products
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead className="text-left">Customer</TableHead>
                    <TableHead className="text-center">Items</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-center">Payment</TableHead>
                    <TableHead className="text-right">Your Revenue</TableHead>
                    <TableHead className="text-right">Expected</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((o) => {
                    const yourItems = o.items.filter((i) => i.product_id);
                    return (
                      <TableRow key={o.id}>
                        <TableCell className="font-mono text-xs">#{o.id.slice(0, 8)}</TableCell>
                        <TableCell className="text-left">
                          <div className="font-medium">{o.customer_name || "Customer"}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatDate(o.created_at)}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {yourItems.reduce((s, i) => s + i.quantity, 0)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={`${statusColor[o.order_status] ?? ""} capitalize`}
                          >
                            {label(o.order_status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="capitalize">
                            {label(o.payment_status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(o.seller_subtotal || 0)}
                        </TableCell>
                        <TableCell className="text-center text-sm text-muted-foreground">
                          {o.expected_delivery_date ? formatDate(o.expected_delivery_date) : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}
