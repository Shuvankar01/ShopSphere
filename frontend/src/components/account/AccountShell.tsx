import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  User as UserIcon,
  MapPin,
  Package,
  Heart,
  GitCompareArrows,
  Bell,
  LifeBuoy,
  Store,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import { cn } from "@/lib/utils";

interface AccountShellProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
}

function getUserInitials(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return "U";
  const parts = fullName.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function AccountShell({ children, title, subtitle }: AccountShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const displayName = user?.full_name?.trim() || "ShopSphere Member";
  const initials = getUserInitials(user?.full_name);

  const navItems = [
    ...(user?.role !== "admin"
      ? [{ label: "Account overview", to: "/dashboard" as const, icon: LayoutDashboard }]
      : []),
    { label: "Profile & security", to: "/profile" as const, icon: UserIcon },
    ...(user?.role !== "admin"
      ? [
          { label: "Address book", to: "/account/addresses" as const, icon: MapPin },
          { label: "My orders", to: "/orders" as const, icon: Package },
          { label: "Wishlist", to: "/wishlist" as const, icon: Heart },
          { label: "Compare", to: "/compare" as const, icon: GitCompareArrows },
          { label: "Notifications", to: "/notifications" as const, icon: Bell },
          { label: "Support requests", to: "/support/tickets" as const, icon: LifeBuoy },
        ]
      : []),
    ...(user?.role === "seller"
      ? [{ label: "Seller workspace", to: "/seller/dashboard" as const, icon: Store }]
      : []),
    ...(user?.role === "admin"
      ? [{ label: "Control center", to: "/control-center" as const, icon: ShieldCheck }]
      : []),
  ];

  const handleSignOut = () => {
    logout();
    navigate({ to: "/login" });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {(title || subtitle) && (
          <div className="mb-6 border-b border-border/60 pb-5">
            {title && (
              <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {title}
              </h1>
            )}
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        )}

        {/* Mobile horizontal account navigation */}
        <nav
          aria-label="Account navigation"
          className="mb-6 flex items-center gap-2 overflow-x-auto pb-2 lg:hidden"
        >
          {navItems.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors motion-reduce:transition-none",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border/70 bg-card text-foreground hover:bg-muted",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-border/70 bg-card px-3.5 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors motion-reduce:transition-none"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign out</span>
          </button>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Desktop Account Sidebar */}
          <aside className="hidden lg:block">
            <div className="rounded-xl border border-border/60 bg-card p-4 shadow-xs">
              <div className="flex items-center gap-3 border-b border-border/60 pb-4">
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
                >
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email ?? ""}</p>
                  {user?.role && (
                    <span className="mt-1 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                      {user.role}
                    </span>
                  )}
                </div>
              </div>

              <nav aria-label="Account sections" className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const active = pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none",
                        active
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-4 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleSignOut}
                  className="w-full min-h-[44px] justify-start gap-3 rounded-xl px-3 text-sm font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Sign out</span>
                </Button>
              </div>
            </div>
          </aside>

          {/* Main Account Content */}
          <main className="min-w-0">{children}</main>
        </div>
      </div>
    </AppShell>
  );
}
