import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Boxes,
  Store,
  ShoppingBag,
  ShieldCheck,
  LifeBuoy,
  MapPin,
  UserRound,
} from "lucide-react";
import { Header } from "./Header";
import { cn } from "@/lib/utils";

interface SellerShellProps {
  children: ReactNode;
}

const SELLER_NAV_LINKS = [
  { label: "Dashboard", to: "/seller/dashboard", icon: LayoutDashboard },
  { label: "Products", to: "/seller/products", icon: Store },
  { label: "Inventory", to: "/seller/inventory", icon: Boxes },
  { label: "Orders", to: "/seller/orders", icon: Package },
  { label: "Pickup Addresses", to: "/seller/addresses", icon: MapPin },
  { label: "Profile", to: "/profile", icon: UserRound },
];

export function SellerShell({ children }: SellerShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isActive = (to: string) => {
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />

      {/* Seller Sub-navigation Bar */}
      <div className="border-b border-border/80 bg-card/80 backdrop-blur-md sticky top-16 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="flex items-center gap-6 overflow-x-auto py-1 scrollbar-none">
            <div className="flex items-center gap-2 border-r border-border/80 pr-4 mr-1">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-secondary/15 text-secondary text-xs font-bold">
                S
              </span>
              <span className="font-display text-sm font-semibold tracking-tight text-foreground whitespace-nowrap">
                Seller Hub
              </span>
            </div>

            <nav className="flex items-center gap-1.5" aria-label="Seller portal navigation">
              {SELLER_NAV_LINKS.map(({ label, to, icon: Icon }) => {
                const active = isActive(to);
                return (
                  <Link
                    key={to}
                    to={to}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden sm:flex items-center gap-3">
            <Link
              to="/products"
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-2 py-1"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Back to Store</span>
            </Link>
          </div>
        </div>
      </div>

      <main id="main-content" className="flex-1 pb-16 focus:outline-none" tabIndex={-1}>
        {children}
      </main>

      {/* Role-specific compact operational console footer */}
      <footer className="mt-auto border-t border-border/80 bg-card py-6 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-foreground">
              ShopSphere Seller Hub
            </span>
            <span aria-hidden="true">·</span>
            <span>Merchant Operations Console</span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <Link
              to="/help"
              className="hover:text-foreground transition-colors flex items-center gap-1"
            >
              <LifeBuoy className="h-3.5 w-3.5" /> Seller Policies
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/support/tickets" className="hover:text-foreground transition-colors">
              Merchant Support
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/products" className="hover:text-foreground transition-colors">
              Customer Storefront
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
