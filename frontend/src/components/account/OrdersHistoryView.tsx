import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
} from "lucide-react";
import { AccountShell } from "@/components/account/AccountShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge } from "@/components/ui/premium";
import { ordersApi } from "@/lib/api/orders";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";

const statusColor: Record<string, string> = {
  pending: "bg-accent/15 text-accent-foreground",
  confirmed: "bg-primary/15 text-primary",
  processing: "bg-primary/15 text-primary",
  packed: "bg-primary/15 text-primary",
  shipped: "bg-accent/15 text-accent-foreground",
  out_for_delivery: "bg-accent/15 text-accent-foreground",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-destructive/15 text-destructive",
  return_requested: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  return_approved: "bg-primary/15 text-primary",
  return_rejected: "bg-destructive/15 text-destructive",
  return_picked_up: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  returned: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  refunded: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
};

const FILTER_TABS = [
  { id: "all", label: "All Orders" },
  { id: "active", label: "Active" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
  { id: "returns", label: "Returns & Refunds" },
];

export function OrdersHistoryView() {
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => ordersApi.list() });

  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const filteredOrders = useMemo(() => {
    if (!orders.data) return [];
    return orders.data.filter((o) => {
      if (activeTab === "active") {
        if (["delivered", "cancelled", "returned", "refunded"].includes(o.order_status)) {
          return false;
        }
      } else if (activeTab === "delivered") {
        if (o.order_status !== "delivered") return false;
      } else if (activeTab === "cancelled") {
        if (o.order_status !== "cancelled") return false;
      } else if (activeTab === "returns") {
        if (!o.order_status.startsWith("return") && o.order_status !== "refunded") return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = o.id.toLowerCase().includes(q);
        const matchesItem = o.items.some(
          (i) =>
            i.product_name.toLowerCase().includes(q) ||
            (i.variant_name && i.variant_name.toLowerCase().includes(q)) ||
            (i.variant_sku && i.variant_sku.toLowerCase().includes(q)),
        );
        if (!matchesId && !matchesItem) return false;
      }

      return true;
    });
  }, [orders.data, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  return (
    <AccountShell
      title="My Orders"
      subtitle="Track packages, review persisted purchase snapshots, and manage cancellations or returns."
    >
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg font-semibold text-foreground">Order history</h2>
            {orders.data && (
              <span className="text-xs text-muted-foreground">
                ({orders.data.length} {orders.data.length === 1 ? "order" : "orders"})
              </span>
            )}
            <PremiumBadge variant="outline" size="sm">
              Demo Environment
            </PremiumBadge>
          </div>
          <Link to="/products">
            <Button variant="outline" size="sm" className="min-h-[44px] gap-1.5 text-xs">
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Continue shopping</span>
            </Button>
          </Link>
        </div>

        {/* Filters and Search Bar */}
        <div className="mt-6 flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
          <div
            role="tablist"
            aria-label="Filter orders by status"
            className="flex gap-1 overflow-x-auto pb-1 sm:pb-0"
          >
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setCurrentPage(1);
                }}
                className={`min-h-[44px] whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none ${
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search orders by ID, product, or SKU"
              placeholder="Search order #, item, or SKU…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="h-10 pl-9 text-xs"
            />
          </div>
        </div>

        {orders.isLoading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : orders.isError ? (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Could not load your orders. Please try again.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => orders.refetch()}
              className="min-h-[44px] gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : !orders.data?.length ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
            <Package className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              You haven't placed any orders yet.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Explore the catalog to place your first demo order.
            </p>
            <Link to="/products">
              <Button className="mt-5 min-h-[44px]">Browse products</Button>
            </Link>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-muted/10 p-10 text-center">
            <p className="text-sm text-muted-foreground">No orders match your filter criteria.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveTab("all");
                setSearchQuery("");
                setCurrentPage(1);
              }}
              className="mt-4 min-h-[44px] text-xs"
            >
              Reset filters
            </Button>
          </div>
        ) : (
          <div className="mt-6 space-y-3.5">
            {paginatedOrders.map((o) => {
              const firstItem = o.items[0];
              const totalUnits = o.items.reduce((sum, item) => sum + item.quantity, 0);
              const remainingItems = Math.max(0, o.items.length - 1);
              return (
                <article
                  key={o.id}
                  className="flex flex-col gap-4 rounded-xl border border-border/60 bg-card p-5 transition-colors hover:border-primary/40 hover:shadow-xs sm:flex-row sm:items-center sm:justify-between motion-reduce:transition-none"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {firstItem?.image_url ? (
                        <img
                          src={resolveImageUrl(firstItem.image_url)}
                          alt={firstItem.product_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Order #{o.id.slice(0, 8).toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(o.id);
                            toast.success("Order ID copied");
                          }}
                          aria-label={`Copy full order ID ${o.id}`}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy ID</span>
                        </button>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(o.created_at)}
                        </span>
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                          Payment: {o.payment_status}
                        </Badge>
                      </div>

                      {firstItem && (
                        <div className="mt-1.5 text-xs text-foreground/90">
                          <span className="font-medium">{firstItem.product_name}</span>
                          <span> × {firstItem.quantity}</span>
                          {firstItem.variant_name && (
                            <span className="text-muted-foreground">
                              {" "}
                              · {firstItem.variant_name}
                              {firstItem.variant_sku ? ` (${firstItem.variant_sku})` : ""}
                            </span>
                          )}
                          {remainingItems > 0 && (
                            <span className="text-muted-foreground">
                              {" "}
                              +{remainingItems} more {remainingItems === 1 ? "item" : "items"}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {o.items.length} {o.items.length === 1 ? "line item" : "line items"} (
                        {totalUnits} {totalUnits === 1 ? "unit" : "units"})
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border/40 pt-3 sm:justify-end sm:border-0 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <div className="mb-0.5 text-[11px] text-muted-foreground">
                        Persisted Total
                      </div>
                      <span className="text-base font-semibold tabular-nums">
                        {formatCurrency(o.total_amount)}
                      </span>
                    </div>

                    <Badge className={`${statusColor[o.order_status] ?? ""} text-xs capitalize`}>
                      {o.order_status.replace(/_/g, " ")}
                    </Badge>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to="/orders/$id/receipt"
                        params={{ id: o.id }}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button variant="ghost" size="sm" className="min-h-[44px] text-xs">
                          Receipt
                        </Button>
                      </Link>
                      <Link to="/orders/$id" params={{ id: o.id }}>
                        <Button variant="outline" size="sm" className="min-h-[44px] text-xs">
                          View Details
                        </Button>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}

            {totalPages > 1 && (
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                <span>
                  Showing {(currentPage - 1) * pageSize + 1}–
                  {Math.min(currentPage * pageSize, filteredOrders.length)} of{" "}
                  {filteredOrders.length} matching orders
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    aria-label="Previous page"
                    className="min-h-[44px] px-3"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="px-2">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    aria-label="Next page"
                    className="min-h-[44px] px-3"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
