import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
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
  AlertTriangle,
  FileText,
  DollarSign,
  TrendingUp,
  Percent,
  CheckCircle2,
  Calendar,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SellerShell } from "@/components/layout/SellerShell";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { sellerOrdersApi } from "@/lib/api/orders";
import { productsApi } from "@/lib/api/products";
import { inventoryApi } from "@/lib/api/inventory";
import { formatCurrency, formatDate } from "@/lib/format";
import type { OrderStatus, SellerOrder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth/AuthContext";

export const Route = createFileRoute("/seller/dashboard")({
  component: () => (
    <RequireAuth roles={["seller", "admin"]}>
      <SellerDashboard />
    </RequireAuth>
  ),
});

const label = (s: string) => s.replace(/_/g, " ");

const statusColor: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  confirmed: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  processing: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  packed: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  shipped: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  out_for_delivery: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-destructive/15 text-destructive",
  return_requested: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  return_approved: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  return_rejected: "bg-destructive/15 text-destructive",
  return_picked_up: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  returned: "bg-muted text-muted-foreground",
  refunded: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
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
  tone?: "accent" | "emerald" | "amber" | "rose" | "muted" | "indigo";
}) {
  const TONE_CLASSES: Record<string, string> = {
    accent: "bg-primary/10 text-primary",
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    rose: "bg-destructive/10 text-destructive",
    muted: "bg-muted text-muted-foreground",
    indigo: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  };
  return (
    <div className="rounded-xl border border-border/60 bg-card p-5 shadow-sm transition-all duration-200 hover:border-primary/40 hover:shadow-md">
      <div
        className={cn("flex h-9 w-9 items-center justify-center rounded-lg", TONE_CLASSES[tone])}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <p className="mt-1 text-xs leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SellerDashboard() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [dateRange, setDateRange] = useState<"all" | "30d" | "7d">("all");

  const orders = useQuery({
    queryKey: ["seller-orders"],
    queryFn: () => sellerOrdersApi.list(),
  });

  const products = useQuery({
    queryKey: ["seller-products", user?.id],
    queryFn: () => productsApi.list({ limit: 100, include_inactive: true, seller_id: user?.id }),
    enabled: !!user?.id,
  });

  const lowStock = useQuery({
    queryKey: ["seller-low-stock"],
    queryFn: () => inventoryApi.lowStock(),
  });

  const returns = useQuery({
    queryKey: ["seller-returns"],
    queryFn: () => sellerOrdersApi.returns(),
  });

  const settlements = useQuery({
    queryKey: ["seller-settlements"],
    queryFn: () => sellerOrdersApi.settlements(),
  });

  const analytics = useQuery({
    queryKey: ["seller-analytics-overview"],
    queryFn: () => sellerOrdersApi.analytics(),
  });

  const ordersData = useMemo(() => orders.data ?? [], [orders.data]);
  const productsData = useMemo(() => products.data?.items ?? [], [products.data?.items]);

  // Filtered metrics calculation
  const metrics = useMemo(() => {
    const totalOrders = ordersData.length;
    const totalUnits = ordersData.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
      0,
    );
    const grossRevenue = ordersData.reduce(
      (sum, o) => sum + o.items.reduce((s, i) => s + i.price * i.quantity, 0),
      0,
    );
    const statusCounts: Record<string, number> = {};
    ordersData.forEach((o) => {
      statusCounts[o.order_status] = (statusCounts[o.order_status] || 0) + 1;
    });

    const activeProducts = productsData.filter((p) => p.is_active).length;
    const pendingActionOrders =
      (statusCounts["pending"] || 0) +
      (statusCounts["confirmed"] || 0) +
      (statusCounts["processing"] || 0);

    return {
      totalOrders,
      totalUnits,
      grossRevenue,
      pendingActionOrders,
      activeProducts,
      totalProducts: productsData.length,
      delivered: statusCounts["delivered"] || 0,
      shipped: statusCounts["shipped"] || 0,
      cancelled: statusCounts["cancelled"] || 0,
      returnsCount: returns.data?.length ?? 0,
      lowStockCount: lowStock.data?.length ?? 0,
    };
  }, [ordersData, productsData, returns.data, lowStock.data]);

  return (
    <SellerShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-6">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              Seller Operations Hub
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Real-time operational metrics, fulfillment queues, and inventory alerts backed by
              persisted marketplace records.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
                queryClient.invalidateQueries({ queryKey: ["seller-products"] });
                queryClient.invalidateQueries({ queryKey: ["seller-low-stock"] });
                queryClient.invalidateQueries({ queryKey: ["seller-returns"] });
                queryClient.invalidateQueries({ queryKey: ["seller-settlements"] });
                toast.success("Operational metrics refreshed");
              }}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" /> Refresh Hub
            </Button>
          </div>
        </div>

        {/* Operational Overview KPI Cards */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 px-1">
            Core Operational Health
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Orders Awaiting Action"
              value={metrics.pendingActionOrders.toLocaleString("en-IN")}
              hint="Pending / confirmed / processing orders"
              icon={Clock}
              tone="amber"
            />
            <KpiCard
              label="Active Catalog Listings"
              value={`${metrics.activeProducts} / ${metrics.totalProducts}`}
              hint="Published / sellable product listings"
              icon={Boxes}
              tone="accent"
            />
            <KpiCard
              label="Low Stock Alerts"
              value={metrics.lowStockCount.toLocaleString("en-IN")}
              hint="Products at or below threshold"
              icon={AlertTriangle}
              tone={metrics.lowStockCount > 0 ? "rose" : "muted"}
            />
            <KpiCard
              label="Active Return Requests"
              value={metrics.returnsCount.toLocaleString("en-IN")}
              hint="Return merchandise authorization items"
              icon={RotateCcw}
              tone={metrics.returnsCount > 0 ? "amber" : "muted"}
            />
          </div>
        </div>

        {/* Financial Accounting & Settlements Section (Simulated) */}
        <div className="rounded-2xl border border-border/60 bg-card p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-lg font-bold text-foreground">
                  Accounting & Settlements (Demo Records)
                </h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Transparent revenue definitions, completed sales calculations, and simulated 10%
                marketplace commission accounting.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10"
            >
              Demo Simulation — No Live Payouts
            </Badge>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Gross Merchandise Value
              </div>
              <div className="text-xl font-bold mt-1 text-foreground">
                {formatCurrency(Number(analytics.data?.revenue || metrics.grossRevenue))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Total placed saleable line items
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Completed Delivered Revenue
              </div>
              <div className="text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                {formatCurrency(Number(settlements.data?.gross_sales || 0))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Delivered orders with settled payment
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Estimated Platform Fee (10%)
              </div>
              <div className="text-xl font-bold mt-1 text-amber-600 dark:text-amber-400">
                {formatCurrency(Number(settlements.data?.estimated_commission || 0))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Standard simulated marketplace fee
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Estimated Net Settlement
              </div>
              <div className="text-xl font-bold mt-1 text-primary">
                {formatCurrency(Number(settlements.data?.estimated_settlement_balance || 0))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Delivered sales net of fees and refunds
              </p>
            </div>
          </div>
        </div>

        {/* Recent Seller Order Line Groups */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Fulfillment Orders ({ordersData.length})
            </div>
            <Link to="/seller/orders" className="text-xs font-medium text-primary hover:underline">
              View All Orders &rarr;
            </Link>
          </div>

          <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            {orders.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : !ordersData.length ? (
              <div className="p-12 text-center">
                <Package className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">
                  No orders containing your products yet.
                </p>
                <Link to="/seller/products">
                  <Button className="mt-5" variant="outline">
                    Manage Products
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
                      <TableHead className="text-right">Seller Line Total</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ordersData.slice(0, 8).map((o) => {
                      const yourItems = o.items.filter((i) => i.product_id);
                      return (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono text-xs">#{o.id.slice(0, 8)}</TableCell>
                          <TableCell className="text-left">
                            <div className="font-medium text-xs sm:text-sm">
                              {o.customer_name || "Customer"}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDate(o.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="text-center text-xs">
                            {yourItems.reduce((s, i) => s + i.quantity, 0)} units
                          </TableCell>
                          <TableCell className="text-center">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${statusColor[o.order_status] ?? "bg-muted"}`}
                            >
                              {label(o.order_status)}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className="capitalize text-[10px]">
                              {label(o.payment_status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold">
                            {formatCurrency(o.seller_subtotal || 0)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Link to="/seller/orders">
                              <Button size="sm" variant="ghost" className="text-xs h-7">
                                Fulfill &rarr;
                              </Button>
                            </Link>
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
      </div>
    </SellerShell>
  );
}
