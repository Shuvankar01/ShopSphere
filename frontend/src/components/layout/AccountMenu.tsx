import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  User,
  LayoutDashboard,
  MapPin,
  Package,
  Heart,
  GitCompareArrows,
  Bell,
  LifeBuoy,
  Store,
  Boxes,
  ShieldCheck,
  Settings,
  ScrollText,
  LogOut,
  ChevronDown,
  FileText,
  HelpCircle,
  Clock,
  AlertTriangle,
} from "lucide-react";
import type { User as UserType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AccountMenuProps {
  user: UserType | null;
  logout: () => void;
}

export function AccountMenu({ user, logout }: AccountMenuProps) {
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const autoOpenedAtRef = React.useRef<number>(0);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = React.useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 140);
  }, [clearCloseTimer]);

  React.useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  // Outside click and Escape key handling
  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleNavigate = (to: string, hash?: string) => {
    setOpen(false);
    clearCloseTimer();
    if (hash) {
      navigate({ to: to as never, hash });
    } else {
      navigate({ to: to as never });
    }
  };

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  const isPendingSeller = user?.role === "customer" && user.seller_application_status === "pending";
  const isRejectedSeller =
    user?.role === "customer" && user.seller_application_status === "rejected";

  const displayName = user
    ? user.role === "seller" && user.seller_application_store_name
      ? user.seller_application_store_name
      : user.full_name.split(" ")[0]
    : "Account";

  const menuItemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer motion-reduce:transition-none";

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={() => {
        clearCloseTimer();
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
          if (!open) autoOpenedAtRef.current = Date.now();
          setOpen(true);
        }
      }}
      onMouseLeave={() => {
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
          scheduleClose();
        }
      }}
      onFocus={() => {
        clearCloseTimer();
        if (!open) autoOpenedAtRef.current = Date.now();
        setOpen(true);
      }}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={user ? "User account menu" : "Account menu"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          // If hover/focus just opened the dropdown as the user moved to click it,
          // keep it open instead of immediately toggling it shut.
          if (open && Date.now() - autoOpenedAtRef.current < 450) {
            autoOpenedAtRef.current = 0;
            return;
          }
          setOpen((prev) => !prev);
        }}
        className={cn(
          "flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-full border border-border/70 px-0 sm:px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer motion-reduce:transition-none",
          open && "bg-muted/80 border-border",
        )}
      >
        {user ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-[11px] font-semibold shrink-0">
            {initials}
          </span>
        ) : (
          <User className="h-4 w-4 text-foreground/85 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden lg:inline max-w-[116px] truncate">{displayName}</span>
        <ChevronDown
          className={cn(
            "hidden sm:inline h-3 w-3 text-muted-foreground opacity-75 transition-transform duration-150 motion-reduce:transition-none",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {/* Dropdown Panel */}
      <div
        role="menu"
        aria-label="Account navigation"
        aria-hidden={!open}
        className={cn(
          "absolute right-0 top-full z-[70] mt-2 w-64 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-xl border border-border bg-white p-1.5 text-popover-foreground shadow-xl transition-all duration-150 dark:bg-slate-900 motion-reduce:transition-none",
          open
            ? "pointer-events-auto scale-100 opacity-100 translate-y-0"
            : "pointer-events-none scale-95 opacity-0 -translate-y-1 invisible",
        )}
      >
        {!user ? (
          <>
            {/* Logged-out header CTA */}
            <div className="rounded-lg bg-muted/40 p-3 mb-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">New customer?</span>
                <Link
                  to="/register"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  Register
                </Link>
              </div>
              <Link
                to="/login"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="mt-2.5 flex w-full items-center justify-center rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Login
              </Link>
            </div>

            <div className="my-1 h-px bg-border/60" />

            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/profile")}
              className={menuItemClass}
            >
              <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>My Profile</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/orders")}
              className={menuItemClass}
            >
              <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Orders</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/wishlist")}
              className={menuItemClass}
            >
              <Heart className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Wishlist</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/seller/apply")}
              className={menuItemClass}
            >
              <Store className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Become a Seller</span>
            </button>

            <div className="my-1 h-px bg-border/60" />

            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/help")}
              className={menuItemClass}
            >
              <HelpCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Help &amp; Customer Care</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleNavigate("/help", "privacy")}
              className={menuItemClass}
            >
              <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Privacy Policy</span>
            </button>
          </>
        ) : (
          <>
            {/* Authenticated Identity Block */}
            <div className="px-2.5 py-2">
              <p className="text-sm font-semibold text-foreground truncate">{user.full_name}</p>
              {user.role === "seller" && user.seller_application_store_name && (
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 truncate">
                  {user.seller_application_store_name}
                </p>
              )}
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
              <span
                className={cn(
                  "mt-1.5 inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                  user.role === "admin"
                    ? "bg-purple-500/10 text-purple-700 dark:text-purple-300"
                    : user.role === "seller"
                      ? "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                      : "bg-primary/10 text-primary",
                )}
              >
                {user.role} Account
              </span>
            </div>

            {isPendingSeller && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigate("/seller/apply")}
                className="mx-1.5 mb-1 flex w-[calc(100%-0.75rem)] items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-left text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-500/15"
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Seller application pending</span>
              </button>
            )}

            {isRejectedSeller && (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigate("/seller/apply")}
                className="mx-1.5 mb-1 flex w-[calc(100%-0.75rem)] items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-left text-[11px] font-medium text-destructive hover:bg-destructive/15"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Seller application rejected</span>
              </button>
            )}

            <div className="my-1 h-px bg-border/60" />

            {/* Admin-specific minimal menu */}
            {user.role === "admin" && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/control-center/settings")}
                  className={menuItemClass}
                >
                  <Settings className="h-4 w-4 text-purple-600" aria-hidden="true" />
                  <span>Profile / Account Settings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/control-center")}
                  className={menuItemClass}
                >
                  <ShieldCheck className="h-4 w-4 text-purple-600" aria-hidden="true" />
                  <span>Admin Control Center</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/control-center/audit-logs")}
                  className={menuItemClass}
                >
                  <ScrollText className="h-4 w-4 text-purple-600" aria-hidden="true" />
                  <span>Audit Logs</span>
                </button>
              </>
            )}

            {/* Seller menu */}
            {user.role === "seller" && (
              <>
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Seller Workspace
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/seller/dashboard")}
                  className={menuItemClass}
                >
                  <Store className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <span>Seller Dashboard</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/seller/orders")}
                  className={menuItemClass}
                >
                  <Package className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <span>Seller Orders</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/seller/products")}
                  className={menuItemClass}
                >
                  <Boxes className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <span>My Listings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/seller/addresses")}
                  className={menuItemClass}
                >
                  <MapPin className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  <span>Pickup / Dispatch Addresses</span>
                </button>
                <div className="my-1 h-px bg-border/60" />
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Account &amp; Shopping
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/profile")}
                  className={menuItemClass}
                >
                  <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>My Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/orders")}
                  className={menuItemClass}
                >
                  <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Orders</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/wishlist")}
                  className={menuItemClass}
                >
                  <Heart className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Wishlist</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/compare")}
                  className={menuItemClass}
                >
                  <GitCompareArrows className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Compare Products</span>
                </button>
              </>
            )}

            {/* Customer menu */}
            {user.role === "customer" && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/dashboard")}
                  className={menuItemClass}
                >
                  <LayoutDashboard className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Customer Dashboard</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/profile")}
                  className={menuItemClass}
                >
                  <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>My Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/orders")}
                  className={menuItemClass}
                >
                  <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Orders</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/wishlist")}
                  className={menuItemClass}
                >
                  <Heart className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Wishlist</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/account/addresses")}
                  className={menuItemClass}
                >
                  <MapPin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Address Book</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/compare")}
                  className={menuItemClass}
                >
                  <GitCompareArrows className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Compare Products</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/notifications")}
                  className={menuItemClass}
                >
                  <Bell className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Notifications</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/support/tickets")}
                  className={menuItemClass}
                >
                  <LifeBuoy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Support Tickets</span>
                </button>
                <div className="my-1 h-px bg-border/60" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate("/seller/apply")}
                  className={menuItemClass}
                >
                  <Store className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Become a Seller</span>
                </button>
              </>
            )}

            <div className="my-1 h-px bg-border/60" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
