import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  Heart,
  MapPin,
  User as UserIcon,
  Store,
  Boxes,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import { AccountShell } from "@/components/account/AccountShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge, PremiumSectionHeader } from "@/components/ui/premium";
import { useAuth } from "@/lib/auth/AuthContext";
import { ordersApi } from "@/lib/api/orders";
import { wishlistApi } from "@/lib/api/wishlist";
import { addressesApi } from "@/lib/api/addresses";
import { formatCurrency, formatDate } from "@/lib/format";

export function AccountDashboardView() {
  const { user } = useAuth();

  const orders = useQuery({
    queryKey: ["orders"],
    queryFn: () => ordersApi.list(),
  });
  const wishlist = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => wishlistApi.get(),
  });
  const addresses = useQuery({
    queryKey: ["addresses"],
    queryFn: () => addressesApi.list(),
  });

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "Member";
  const defaultAddress = addresses.data?.find((a) => a.is_default) ?? addresses.data?.[0] ?? null;

  const summaryItems = [
    {
      label: "Orders",
      value: orders.isLoading
        ? "Loading…"
        : orders.isError
          ? "Unavailable"
          : String(orders.data?.length ?? 0),
      icon: Package,
      to: "/orders" as const,
    },
    {
      label: "Wishlist",
      value: wishlist.isLoading
        ? "Loading…"
        : wishlist.isError
          ? "Unavailable"
          : String(wishlist.data?.items?.length ?? 0),
      icon: Heart,
      to: "/wishlist" as const,
    },
    {
      label: "Saved addresses",
      value: addresses.isLoading
        ? "Loading…"
        : addresses.isError
          ? "Unavailable"
          : String(addresses.data?.length ?? 0),
      icon: MapPin,
      to: "/account/addresses" as const,
    },
    {
      label: "Profile & security",
      value: user?.full_name?.trim() || "Manage",
      icon: UserIcon,
      to: "/profile" as const,
    },
    ...(user?.role === "seller"
      ? [
          {
            label: "Seller hub",
            value: "Manage store",
            icon: Store,
            to: "/seller/products" as const,
          },
          {
            label: "Inventory",
            value: "Stock levels",
            icon: Boxes,
            to: "/seller/inventory" as const,
          },
        ]
      : []),
  ];

  return (
    <AccountShell
      title={`Welcome back, ${firstName}`}
      subtitle="Manage your profile, security, saved addresses, and recent activity."
    >
      {/* Account Summary Links */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryItems.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className="group min-h-[44px] rounded-xl border border-border/60 bg-card p-5 shadow-xs transition-all duration-200 hover:border-primary/40 hover:shadow-md motion-reduce:transition-none"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <item.icon className="h-5 w-5" />
            </div>
            <div className="mt-4">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground group-hover:text-primary transition-colors motion-reduce:transition-none">
                {item.label}
              </div>
              <div className="mt-1 truncate text-lg font-semibold tabular-nums text-foreground">
                {item.value}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Saved Default Address Snapshot */}
      <section className="mt-8 rounded-xl border border-border/60 bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-foreground">
            Default delivery address
          </h2>
          <Link
            to="/account/addresses"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <span>Manage addresses</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {addresses.isLoading ? (
          <Skeleton className="mt-4 h-16 w-full rounded-lg" />
        ) : addresses.isError ? (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Could not load your saved addresses right now.</span>
          </div>
        ) : !defaultAddress ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No saved addresses yet. Add a delivery address in Profile &amp; Security for faster
            checkout.
          </p>
        ) : (
          <div className="mt-4 rounded-lg border border-border/60 bg-muted/20 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">{defaultAddress.recipient_name}</span>
              {defaultAddress.label && (
                <PremiumBadge variant="muted" size="sm">
                  {defaultAddress.label}
                </PremiumBadge>
              )}
              {defaultAddress.is_default && (
                <PremiumBadge variant="secondary" size="sm">
                  Default
                </PremiumBadge>
              )}
            </div>
            <p className="mt-1 text-muted-foreground">
              {defaultAddress.line1}
              {defaultAddress.line2 ? `, ${defaultAddress.line2}` : ""}
            </p>
            <p className="text-muted-foreground">
              {defaultAddress.city}
              {defaultAddress.state ? `, ${defaultAddress.state}` : ""} {defaultAddress.postal_code}
              , {defaultAddress.country}
            </p>
          </div>
        )}
      </section>

      {/* Recent Orders */}
      <section className="mt-8">
        <PremiumSectionHeader
          title="Recent orders"
          subtitle={
            orders.isLoading
              ? undefined
              : orders.isError
                ? "Unable to load recent orders."
                : orders.data?.length
                  ? undefined
                  : "You have not placed any orders yet."
          }
          action={
            orders.data && orders.data.length > 0 ? (
              <Link
                to="/orders"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-primary hover:underline"
              >
                View all orders
              </Link>
            ) : undefined
          }
        />

        {orders.isLoading ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        ) : orders.isError ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Could not load your orders. Please try again shortly.</span>
          </div>
        ) : !orders.data?.length ? (
          <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
            <p className="text-sm text-muted-foreground">No orders placed yet.</p>
            <Link to="/products">
              <Button variant="outline" className="mt-4 min-h-[44px]">
                Browse products
              </Button>
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {orders.data.slice(0, 5).map((o) => (
              <Link
                key={o.id}
                to="/orders/$id"
                params={{ id: o.id }}
                className="flex min-h-[44px] items-center justify-between gap-4 rounded-xl border border-border/60 bg-card p-4 transition-colors hover:border-primary/40 motion-reduce:transition-none"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">#{o.id.slice(0, 8)}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(o.created_at)}</div>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-sm">
                  <PremiumBadge
                    variant={o.order_status === "delivered" ? "success" : "muted"}
                    size="sm"
                  >
                    {o.order_status.charAt(0).toUpperCase() + o.order_status.slice(1)}
                  </PremiumBadge>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(o.total_amount)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </AccountShell>
  );
}
