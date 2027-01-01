import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  ChevronRight,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Tags,
  Ticket,
  Users,
  LifeBuoy,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth/AuthContext";
import { notificationsApi } from "@/lib/api/notifications";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * Administrative navigation only. This intentionally has no catalog search,
 * cart, wishlist, seller storefront or customer account shortcuts.
 */
const NAV_GROUPS: NavGroup[] = [
  {
    label: "Command",
    items: [
      { label: "Overview", to: "/control-center", icon: LayoutDashboard },
      { label: "Analytics", to: "/control-center/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Users", to: "/control-center/users", icon: Users },
      { label: "Sellers", to: "/control-center/sellers", icon: Store },
    ],
  },
  {
    label: "Catalog",
    items: [
      { label: "Products", to: "/control-center/products", icon: Package },
      { label: "Categories", to: "/control-center/categories", icon: FolderTree },
      { label: "Brands", to: "/control-center/brands", icon: Tags },
      {
        label: "Catalog Requests",
        to: "/control-center/catalog-requests",
        icon: ClipboardList,
      },
    ],
  },
  {
    label: "Commerce",
    items: [
      { label: "Orders", to: "/control-center/orders", icon: ShoppingCart },
      {
        label: "Returns and Refunds",
        to: "/control-center/returns",
        icon: RotateCcw,
      },
      { label: "Reviews", to: "/control-center/reviews", icon: Star },
      { label: "Coupons", to: "/control-center/coupons", icon: Ticket },
      { label: "Banners", to: "/control-center/banners", icon: Tags },
      { label: "Support Tickets", to: "/control-center/tickets", icon: LifeBuoy },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Notifications", to: "/control-center/notifications", icon: Bell },
      { label: "Audit Logs", to: "/control-center/audit-logs", icon: ScrollText },
      { label: "Settings", to: "/control-center/settings", icon: Settings },
    ],
  },
];

function initials(name: string | undefined): string {
  if (!name) return "A";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function isActive(pathname: string, to: string): boolean {
  if (to === "/control-center") {
    return pathname === "/control-center" || pathname === "/control-center/";
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);

  const signOut = () => {
    logout();
    navigate({ to: "/login", replace: true });
  };

  return (
    <div className="min-h-screen bg-muted/20">
      {/* Skip link for keyboard users */}
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-md focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border/70 bg-card lg:flex">
        <AdminBrand />
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Administration">
          <AdminNav pathname={pathname} />
        </nav>
        <div className="border-t border-border/70 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{user?.full_name}</div>
              <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Administrator access · Local portfolio environment
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/70 bg-background/90 px-4 backdrop-blur-xl sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open admin navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>

          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="h-5 w-5 shrink-0 text-accent" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">Administrator</div>
              <div className="truncate text-[11px] text-muted-foreground">
                ShopSphere control center
              </div>
            </div>
          </div>
          <Badge variant="outline" className="hidden capitalize sm:inline-flex">
            {user?.role ?? "admin"}
          </Badge>

          <div className="ml-auto flex items-center gap-1.5">
            <AdminNotificationsMenu />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 px-2" aria-label="Admin account">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                    {initials(user?.full_name)}
                  </span>
                  <span className="hidden max-w-32 truncate text-sm font-medium sm:block">
                    {user?.full_name}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>
                  <div className="font-medium">{user?.full_name}</div>
                  <div className="text-xs font-normal text-muted-foreground">{user?.email}</div>
                  <div className="mt-1 text-[11px] font-normal capitalize text-accent">
                    {user?.role} account
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate({ to: "/control-center/settings" })}>
                  <Settings className="mr-2 h-4 w-4" /> Account settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={signOut}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" /> Secure sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main
          id="admin-main-content"
          className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 lg:p-8 focus:outline-none"
          tabIndex={-1}
        >
          {children}
        </main>

        <footer className="border-t border-border/70 px-4 py-5 text-center text-xs text-muted-foreground sm:px-6">
          ShopSphere Admin Console · Payments and refunds are simulated · Local portfolio
          application (not a production deployment)
        </footer>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-80 flex-col p-0">
          <SheetHeader className="border-b border-border/70 p-5 text-left">
            <SheetTitle className="sr-only">Admin navigation</SheetTitle>
            <AdminBrand />
          </SheetHeader>
          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Administration">
            <AdminNav pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </nav>
          <div className="border-t border-border/70 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(user?.full_name)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{user?.full_name}</div>
                <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function AdminBrand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-foreground text-background">
        <ShieldCheck className="h-4 w-4" />
      </div>
      <div>
        <div className="font-display text-base font-semibold leading-tight">ShopSphere</div>
        <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Admin console
        </div>
      </div>
    </div>
  );
}

function AdminNav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <div className="space-y-6">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.to);
              return (
                <li key={item.to}>
                  <Link
                    to={item.to as never}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-accent/10 text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {active && (
                      <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" />
                    )}
                    <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-accent" : "")} />
                    <span className="truncate">{item.label}</span>
                    {active && <ChevronRight className="ml-auto h-3.5 w-3.5 text-accent" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AdminNotificationsMenu() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
    refetchInterval: 30_000,
  });
  const unread = notifications.data?.filter((item) => !item.is_read).length ?? 0;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: invalidate,
  });
  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: invalidate,
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Admin notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Admin notifications</span>
          {unread > 0 && (
            <button
              className="text-xs font-normal text-muted-foreground hover:text-foreground"
              onClick={() => markAllRead.mutate()}
            >
              Mark all read
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {notifications.data && notifications.data.length > 0 ? (
          <div className="max-h-80 overflow-y-auto">
            {notifications.data.slice(0, 10).map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                className="flex flex-col items-start gap-1 py-2"
                onClick={() => !notification.is_read && markRead.mutate(notification.id)}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className={notification.is_read ? "font-normal" : "font-semibold"}>
                    {notification.title}
                  </span>
                  {!notification.is_read && <span className="h-2 w-2 rounded-full bg-accent" />}
                </div>
                <span className="text-xs text-muted-foreground">{notification.body}</span>
                <span className="text-[10px] text-muted-foreground">
                  {formatDateTime(notification.created_at)}
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        ) : (
          <div className="px-3 py-6 text-center text-sm text-muted-foreground">
            No admin notifications
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => navigate({ to: "/control-center/notifications" })}
          className="justify-center text-xs font-medium text-accent"
        >
          Open notification center
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
