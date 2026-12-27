import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Heart,
  ShoppingCart,
  Store,
  Package,
  Boxes,
  Bell,
  Menu,
  Sparkles,
  HelpCircle,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  LifeBuoy,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { useCart } from "@/hooks/useCart";
import { wishlistApi } from "@/lib/api/wishlist";
import { notificationsApi } from "@/lib/api/notifications";
import { categoriesApi } from "@/lib/api/categories";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CartQuantityBadge } from "@/components/ui/premium";
import { SearchCombobox } from "./SearchCombobox";
import { CategoryNavigation } from "./CategoryNavigation";
import { AccountMenu } from "./AccountMenu";
import { buildDepartmentTree, getCategoryIcon, getDepartmentMeta } from "./categoryIcons";

export function Header() {
  const { user, logout } = useAuth();
  const { data: cart } = useCart();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [expandedDeptId, setExpandedDeptId] = React.useState<string | null>(null);
  const [isScrolled, setIsScrolled] = React.useState(false);

  // Scroll listener for sticky header elevation & subtle styling
  React.useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Wishlist query (authenticated only)
  const wishlist = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => wishlistApi.get(),
    enabled: !!user,
  });

  // Notifications query (authenticated only)
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
    enabled: !!user,
    refetchInterval: 30000,
  });

  const unread = notifications.data?.filter((n) => !n.is_read).length ?? 0;
  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  // Category listing for mobile drawer
  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
    staleTime: 5 * 60 * 1000,
  });

  const { departments: mobileDepartments, childrenByParent: mobileChildrenByParent } =
    React.useMemo(() => buildDepartmentTree(categories), [categories]);

  const currentCategoryParam = useRouterState({
    select: (s) => (s.location.search as { category?: string })?.category,
  });

  const itemCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const wishlistCount = wishlist.data?.items.length ?? 0;

  const isActive = (to: string) => {
    if (to === "/") return pathname === "/";
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <>
      {/* Skip to main content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-md focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring font-medium text-xs"
      >
        Skip to main content
      </a>

      {/* Main Sticky Header */}
      <header
        className={cn(
          "sticky top-0 z-40 w-full transition-all duration-200",
          isScrolled
            ? "border-b border-border/80 bg-background/95 backdrop-blur-md shadow-xs"
            : "border-b border-border/50 bg-background/90 backdrop-blur-sm",
        )}
      >
        {/* Row 1: Primary Header — elevated stacking context so account dropdown paints above Row 2 & sub-navs */}
        <div className="relative z-50 mx-auto flex h-16 max-w-7xl items-center justify-between gap-1.5 px-2.5 sm:gap-4 sm:px-6 lg:px-8">
          {/* Left: Brand Identity */}
          <div className="flex items-center gap-2 sm:gap-6 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-1.5 sm:gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg pr-0.5 sm:pr-1 min-w-0"
            >
              <div className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-transform hover:scale-105 duration-150 shrink-0">
                <Store className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-display text-base sm:text-xl font-bold tracking-tight text-foreground leading-none truncate">
                  ShopSphere
                </span>
                <span className="text-[10px] font-semibold text-primary uppercase tracking-wider mt-0.5 hidden sm:inline">
                  Marketplace
                </span>
              </div>
            </Link>

            {/* Quick Primary Nav Links for larger screens */}
            <nav className="hidden xl:flex items-center gap-1" aria-label="Quick navigation">
              <Link
                to="/"
                aria-current={isActive("/") ? "page" : undefined}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors",
                  isActive("/")
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                Home
              </Link>
              <Link
                to="/products"
                aria-current={pathname === "/products" ? "page" : undefined}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors",
                  pathname === "/products"
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                Shop All
              </Link>
            </nav>
          </div>

          {/* Center: Search Combobox with suggestions & Ctrl+K */}
          <div className="hidden md:flex flex-1 max-w-xl mx-2 lg:mx-6">
            <SearchCombobox
              placeholder="Search products, brands, essentials…"
              ariaLabel="Search products"
            />
          </div>

          {/* Right: Actions (Wishlist, Cart, Notifications, Account) */}
          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
            {/* Wishlist Link */}
            <Link to="/wishlist">
              <Button
                variant="ghost"
                size="icon"
                className="relative h-8 w-8 sm:h-9 sm:w-9 rounded-full hover:bg-muted/80 text-foreground/80 hover:text-foreground"
                aria-label="Wishlist"
              >
                <Heart className="h-4 w-4 sm:h-5 sm:w-5" />
                {wishlistCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold text-secondary-foreground shadow-2xs">
                    {wishlistCount}
                  </span>
                )}
              </Button>
            </Link>

            {/* Cart Link with Quantity Badge */}
            <Link to="/cart">
              <Button
                variant="ghost"
                size="icon"
                className="relative h-8 w-8 sm:h-9 sm:w-9 rounded-full hover:bg-muted/80 text-foreground/80 hover:text-foreground"
                aria-label="Cart"
              >
                <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5" />
                <CartQuantityBadge count={itemCount} />
              </Button>
            </Link>

            {/* Notifications Menu (Authenticated Only) */}
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full hover:bg-muted/80 text-foreground/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                      {unread}
                    </span>
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-80 p-1 rounded-xl shadow-xl border-border/80"
                >
                  <DropdownMenuLabel className="flex items-center justify-between p-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Notifications
                    </span>
                    {unread > 0 && (
                      <button
                        className="text-xs font-medium text-primary hover:underline"
                        onClick={() => markAllRead.mutate()}
                      >
                        Mark all read
                      </button>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {notifications.data && notifications.data.length > 0 ? (
                    <div className="max-h-80 overflow-y-auto space-y-0.5">
                      {notifications.data.slice(0, 10).map((n) => (
                        <DropdownMenuItem
                          key={n.id}
                          className="flex flex-col items-start gap-1 p-2.5 rounded-lg cursor-pointer"
                          onClick={() => {
                            if (!n.is_read) markRead.mutate(n.id);
                          }}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span
                              className={`text-xs ${!n.is_read ? "font-bold text-foreground" : "text-muted-foreground"}`}
                            >
                              {n.title}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {formatDateTime(n.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">{n.body}</p>
                        </DropdownMenuItem>
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      No notifications yet
                    </div>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    asChild
                    className="justify-center py-2 text-xs font-medium text-primary cursor-pointer"
                  >
                    <Link to="/notifications">View all notifications</Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Unified Account / Profile Dropdown */}
            <div className="shrink-0">
              <AccountMenu user={user} logout={logout} />
            </div>

            {/* Mobile/Tablet Menu Hamburger Button */}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden rounded-full h-8 w-8 sm:h-10 sm:w-10"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Mobile Search Row (Narrow screens only) */}
        <div className="md:hidden px-4 pb-3">
          <SearchCombobox placeholder="Search catalog…" ariaLabel="Mobile query input" />
        </div>

        {/* Row 2: Secondary Category Navigation & Mega-menu */}
        <CategoryNavigation isScrolled={isScrolled} />
      </header>

      {/* Mobile Navigation Drawer Sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="left"
          className="flex w-84 max-w-[85vw] flex-col p-0 border-r border-border/80 bg-background shadow-2xl"
        >
          <SheetHeader className="border-b border-border/60 p-5 text-left bg-muted/30">
            <SheetTitle className="sr-only">Main Navigation Menu</SheetTitle>
            <div className="flex items-center justify-between">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <Store className="h-4 w-4" />
                </div>
                <span className="font-display text-lg font-bold tracking-tight text-foreground">
                  ShopSphere
                </span>
              </Link>
            </div>
          </SheetHeader>

          <nav
            className="flex-1 overflow-y-auto px-5 py-4 space-y-6"
            aria-label="Mobile navigation"
          >
            {/* Quick Actions */}
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-2">
                Discover
              </span>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                  isActive("/")
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-foreground hover:bg-muted",
                )}
              >
                <Store className="h-4 w-4" />
                <span>Home Storefront</span>
              </Link>
              <Link
                to="/products"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                  pathname === "/products"
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-foreground hover:bg-muted",
                )}
              >
                <Package className="h-4 w-4" />
                <span>Shop All Products</span>
              </Link>
            </div>

            {/* Two-Level Department Accordion in Mobile/Tablet View (one open at a time) */}
            {mobileDepartments.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-2">
                  BROWSE DEPARTMENTS
                </span>
                <div className="space-y-0.5" role="region" aria-label="Department accordion">
                  {mobileDepartments.map((dept) => {
                    const children = mobileChildrenByParent[dept.id] ?? [];
                    const hasChildren = children.length > 0;
                    const isExpanded = expandedDeptId === dept.id;
                    const Icon = getCategoryIcon(dept);
                    const meta = getDepartmentMeta(dept);
                    const deptIsActive =
                      currentCategoryParam === dept.id ||
                      (dept.slug != null && currentCategoryParam === dept.slug);
                    const childIsActive = children.some(
                      (c) =>
                        currentCategoryParam === c.id ||
                        (c.slug != null && currentCategoryParam === c.slug),
                    );
                    const panelId = `mobile-dept-panel-${dept.id}`;

                    if (!hasChildren) {
                      return (
                        <Link
                          key={dept.id}
                          to="/products"
                          search={{ category: dept.slug || dept.id } as never}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex min-h-[44px] items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            deptIsActive
                              ? "bg-primary/10 text-primary font-semibold"
                              : "text-foreground hover:bg-muted",
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={cn("h-4 w-4 shrink-0", meta?.accentText ?? "text-primary")}
                              aria-hidden="true"
                            />
                            <span className="truncate">{dept.name}</span>
                          </div>
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      );
                    }

                    return (
                      <div key={dept.id} className="rounded-xl overflow-hidden">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={panelId}
                          onClick={() =>
                            setExpandedDeptId((prev) => (prev === dept.id ? null : dept.id))
                          }
                          className={cn(
                            "flex w-full min-h-[44px] items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            isExpanded || deptIsActive || childIsActive
                              ? "bg-primary/8 text-primary font-semibold"
                              : "text-foreground hover:bg-muted",
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={cn("h-4 w-4 shrink-0", meta?.accentText ?? "text-primary")}
                              aria-hidden="true"
                            />
                            <span className="truncate">{dept.name}</span>
                          </div>
                          <ChevronDown
                            aria-hidden="true"
                            className={cn(
                              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                              isExpanded && "rotate-180 text-primary",
                            )}
                          />
                        </button>

                        <div
                          id={panelId}
                          className={cn(
                            "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                            isExpanded
                              ? "grid-rows-[1fr] opacity-100"
                              : "grid-rows-[0fr] opacity-0 pointer-events-none",
                          )}
                          aria-hidden={!isExpanded}
                        >
                          <div className="overflow-hidden">
                            <div className="ml-5 my-1 pl-3 border-l-2 border-border/70 space-y-0.5">
                              <Link
                                to="/products"
                                search={{ category: dept.slug || dept.id } as never}
                                tabIndex={isExpanded ? 0 : -1}
                                onClick={() => setMobileMenuOpen(false)}
                                className={cn(
                                  "flex min-h-[44px] items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                  deptIsActive
                                    ? "bg-primary/10 text-primary"
                                    : "text-primary hover:bg-primary/8",
                                )}
                              >
                                <span>View All {dept.name}</span>
                                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              </Link>
                              {children.map((child) => {
                                const isChildActive =
                                  currentCategoryParam === child.id ||
                                  (child.slug != null && currentCategoryParam === child.slug);
                                return (
                                  <Link
                                    key={child.id}
                                    to="/products"
                                    search={{ category: child.slug || child.id } as never}
                                    tabIndex={isExpanded ? 0 : -1}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={cn(
                                      "flex min-h-[44px] items-center justify-between px-2.5 py-2 rounded-lg text-xs sm:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                      isChildActive
                                        ? "bg-primary/10 text-primary font-semibold"
                                        : "text-foreground/85 hover:bg-muted hover:text-foreground",
                                    )}
                                  >
                                    <span className="truncate">{child.name}</span>
                                    <ChevronRight
                                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60"
                                      aria-hidden="true"
                                    />
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Account & Role Section */}
            <div className="space-y-1 border-t border-border/60 pt-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-2">
                My Account
              </span>
              {user ? (
                <div className="space-y-1">
                  <div className="px-3 py-2 bg-muted/40 rounded-xl mb-2">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {user.full_name}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                  </div>

                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Store className="h-4 w-4 text-muted-foreground" />
                    <span>Customer Dashboard</span>
                  </Link>
                  <Link
                    to="/orders"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <span>My Orders</span>
                  </Link>
                  <Link
                    to="/wishlist"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Heart className="h-4 w-4 text-muted-foreground" />
                    <span>Wishlist ({wishlistCount})</span>
                  </Link>

                  {user.role === "seller" && (
                    <>
                      <div className="h-px bg-border/60 my-2" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 px-2">
                        Seller Center
                      </span>
                      <Link
                        to="/seller/dashboard"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                      >
                        <Store className="h-4 w-4 text-teal-600" />
                        <span>Seller Overview</span>
                      </Link>
                      <Link
                        to="/seller/orders"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                      >
                        <Package className="h-4 w-4 text-teal-600" />
                        <span>Fulfill Orders</span>
                      </Link>
                      <Link
                        to="/seller/products"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                      >
                        <Boxes className="h-4 w-4 text-teal-600" />
                        <span>Manage Products</span>
                      </Link>
                    </>
                  )}

                  {user.role === "admin" && (
                    <>
                      <div className="h-px bg-border/60 my-2" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 px-2">
                        Governance
                      </span>
                      <Link
                        to="/control-center"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-foreground hover:bg-muted"
                      >
                        <ShieldCheck className="h-4 w-4 text-purple-600" />
                        <span>Control Center</span>
                      </Link>
                    </>
                  )}

                  <div className="h-px bg-border/60 my-2" />
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
                  >
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center py-2 px-3 rounded-xl border border-border/80 text-xs font-semibold text-foreground hover:bg-muted text-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center py-2 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover text-center"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>

            {/* Merchant Application & Support links */}
            <div className="space-y-1 border-t border-border/60 pt-4">
              <Link
                to="/seller/apply"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-amber-600 hover:bg-amber-500/10"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Become a ShopSphere Seller</span>
              </Link>
              <Link
                to="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:bg-muted"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Customer Help & FAQ</span>
              </Link>
              <Link
                to="/support/tickets"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:bg-muted"
              >
                <LifeBuoy className="h-3.5 w-3.5" />
                <span>Support Tickets</span>
              </Link>
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
