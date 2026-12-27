/**
 * Premium reusable components for ShopSphere marketplace redesign.
 * Consistent design system: Indigo primary, Coral secondary, Teal accent.
 * Vibrant Premium Commerce visual identity.
 */
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  ArrowRight,
  Heart,
  ShoppingCart,
  Star,
  Truck,
  ShieldCheck,
  Zap,
  Gift,
  Calendar,
  Menu,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";

/* ------------------------------------------------------------------ */
/* Badge variants                                                     */
/* ------------------------------------------------------------------ */

export const premiumBadge = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/90",
        outline: "border border-border bg-background text-foreground hover:bg-muted/50",
        success:
          "border-transparent bg-success text-success-foreground shadow-xs hover:bg-success/90",
        warning:
          "border-transparent bg-warning text-warning-foreground shadow-xs hover:bg-warning/90",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90",
        muted: "border-transparent bg-muted text-muted-foreground",
        info: "border-transparent bg-accent text-accent-foreground shadow-xs hover:bg-accent/90",
        promotion:
          "border-transparent bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/90",
        verified: "border-accent/30 bg-accent/10 text-accent font-medium shadow-none",
        discount: "border-secondary/30 bg-secondary/10 text-secondary font-bold shadow-none",
        neutral: "border-border/80 bg-muted/40 text-foreground font-normal shadow-none",
      },
      size: {
        sm: "px-2 py-0.5 text-[10px]",
        md: "px-2.5 py-0.5 text-xs",
        lg: "px-3 py-1 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export function PremiumBadge({
  className,
  variant,
  size,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof premiumBadge>) {
  return <div className={cn(premiumBadge({ variant, size }), className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Premium button variants                                            */
/* ------------------------------------------------------------------ */

export const premiumButton = cva(
  "inline-flex items-center justify-center rounded-lg text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow hover:bg-primary/90 active:scale-95",
        secondary:
          "bg-secondary text-secondary-foreground shadow hover:bg-secondary/90 active:scale-95",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground active:scale-95",
        ghost: "hover:bg-accent active:scale-95",
        destructive:
          "bg-destructive text-destructive-foreground shadow hover:bg-destructive/90 active:scale-95",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4 py-2",
        lg: "h-10 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface PremiumButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof premiumButton> {
  asChild?: boolean;
}

export function PremiumButton({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: PremiumButtonProps) {
  return <button className={cn(premiumButton({ variant, size }), className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Price tag                                                          */
/* ------------------------------------------------------------------ */

export interface PriceTagProps {
  price: number | string | null | undefined;
  mrp?: number | string | null | undefined;
  className?: string;
}

export function PriceTag({ price, mrp, className }: PriceTagProps) {
  const value = Number(price ?? 0);
  const list = mrp != null ? Number(mrp) : null;
  const showDiscount = list != null && list > value;

  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <span className="font-semibold text-foreground">{formatCurrency(value)}</span>
      {showDiscount && (
        <>
          <span className="text-xs text-muted-foreground line-through">{formatCurrency(list)}</span>
          <PremiumBadge variant="warning" size="sm">
            {Math.round(((list - value) / list) * 100)}% OFF
          </PremiumBadge>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium card surface                                               */
/* ------------------------------------------------------------------ */

export interface PremiumCardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export function PremiumCard({ className, children, hover = true, ...props }: PremiumCardProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm transition-all duration-200 card-lift",
        hover && "hover:border-accent/60 hover:shadow-lg hover:-translate-y-1",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PremiumCardBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 sm:p-6", className)} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Premium section header                                             */
/* ------------------------------------------------------------------ */

export interface PremiumSectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function PremiumSectionHeader({ title, subtitle, action }: PremiumSectionHeaderProps) {
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action && <div className="self-start sm:self-center">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium empty state                                                */
/* ------------------------------------------------------------------ */

export interface PremiumEmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  icon?: React.ElementType;
}

export function PremiumEmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  icon: Icon,
}: PremiumEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 p-12 sm:p-16 text-center text-sm text-muted-foreground animate-in">
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-muted/50">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
      )}
      <h3 className="mb-1 text-sm font-semibold text-foreground">{title}</h3>
      {description && <p className="mb-4 text-xs max-w-sm mx-auto">{description}</p>}
      {actionLabel && actionHref && (
        <Button asChild>
          <a href={actionHref} className="text-sm font-medium text-primary">
            {actionLabel} <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </a>
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Skeleton product card                                              */
/* ------------------------------------------------------------------ */

export function PremiumSkeletonProduct() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="aspect-square bg-muted">
        <Skeleton className="h-full w-full" />
      </div>
      <div className="flex flex-col gap-2 p-4">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-4 w-full" />
        <div className="mt-auto flex items-end justify-between pt-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium skeleton (generic)                                         */
/* ------------------------------------------------------------------ */

export function PremiumSkeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-muted", className)} />;
}

/* ------------------------------------------------------------------ */
/* Premium status badge                                               */
/* ------------------------------------------------------------------ */

export interface PremiumStatusBadgeProps {
  status: string;
  size?: "sm" | "md";
}

export function PremiumStatusBadge({ status, size = "sm" }: PremiumStatusBadgeProps) {
  const statusConfig: Record<string, { variant: string; label: string }> = {
    pending: { variant: "warning", label: "Pending" },
    confirmed: { variant: "primary", label: "Confirmed" },
    processing: { variant: "primary", label: "Processing" },
    packed: { variant: "primary", label: "Packed" },
    shipped: { variant: "accent", label: "Shipped" },
    out_for_delivery: { variant: "accent", label: "Out for Delivery" },
    delivered: { variant: "success", label: "Delivered" },
    cancelled: { variant: "destructive", label: "Cancelled" },
    return_requested: { variant: "warning", label: "Return Requested" },
    return_approved: { variant: "success", label: "Return Approved" },
    return_rejected: { variant: "destructive", label: "Return Rejected" },
    return_picked_up: { variant: "accent", label: "Picked Up" },
    returned: { variant: "accent", label: "Returned" },
    refunded: { variant: "success", label: "Refunded" },
    active: { variant: "success", label: "Active" },
    suspended: { variant: "warning", label: "Suspended" },
    deactivated: { variant: "destructive", label: "Deactivated" },
    not_applied: { variant: "muted", label: "Not Applied" },
    approved: { variant: "success", label: "Approved" },
    rejected: { variant: "destructive", label: "Rejected" },
  };

  const config = statusConfig[status] || { variant: "muted", label: status };
  const label = config.label.charAt(0).toUpperCase() + config.label.slice(1);

  return (
    <PremiumBadge
      variant={config.variant as VariantProps<typeof premiumBadge>["variant"]}
      size={size}
    >
      {label}
    </PremiumBadge>
  );
}

/* ------------------------------------------------------------------ */
/* Premium stat card                                                  */
/* ------------------------------------------------------------------ */

export interface PremiumStatCardProps {
  title: string;
  value: React.ReactNode;
  subtitle?: string;
  icon?: React.ElementType;
  tone?: "primary" | "secondary" | "accent" | "success" | "warning" | "destructive";
}

export function PremiumStatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "primary",
}: PremiumStatCardProps) {
  const toneConfig: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    secondary: "bg-secondary/10 text-secondary",
    accent: "bg-accent/10 text-accent",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    destructive: "bg-destructive/10 text-destructive",
  };

  return (
    <PremiumCard hover={false}>
      <div className="flex items-start gap-3 p-5 sm:p-6">
        {Icon && (
          <div className="flex h-9 w-9 items-center justify-center rounded-lg {toneConfig[tone]} shrink-0">
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div className="flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {title}
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</div>
          {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
    </PremiumCard>
  );
}

/* ------------------------------------------------------------------ */
/* Premium search                                                     */
/* ------------------------------------------------------------------ */

export interface PremiumSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function PremiumSearch({
  value,
  onChange,
  placeholder = "Search products…",
}: PremiumSearchProps) {
  return (
    <div className="relative w-full">
      <div className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground">
        <SearchIcon className="h-4 w-4" />
      </div>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="premium-field-input pl-9"
      />
    </div>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21 -4.3-4.3" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Trust indicators                                                   */
/* ------------------------------------------------------------------ */

export function TrustIndicators({ className }: { className?: string } = {}) {
  return (
    <div className={cn("mt-10 flex flex-wrap gap-6 text-sm text-muted-foreground", className)}>
      <div className="flex items-center gap-2">
        <Truck className="h-4 w-4 text-primary" />
        <span>Tracked delivery</span>
      </div>
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-accent" />
        <span>Buyer protection</span>
      </div>
      <div className="flex items-center gap-2">
        <Star className="h-4 w-4 text-warning" />
        <span>Verified sellers</span>
      </div>
      <div className="flex items-center gap-2">
        <Calendar className="h-4 w-4 text-secondary" />
        <span>7-day returns</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium filter chip                                                */
/* ------------------------------------------------------------------ */

export interface PremiumFilterChipProps {
  label: string;
  onRemove: () => void;
}

export function PremiumFilterChip({ label, onRemove }: PremiumFilterChipProps) {
  return (
    <PremiumBadge
      variant="outline"
      size="sm"
      className="flex items-center gap-1.5 cursor-pointer hover:bg-accent/10"
      onClick={onRemove}
    >
      {label} <X className="h-3 w-3" />
    </PremiumBadge>
  );
}

/* ------------------------------------------------------------------ */
/* Premium page header                                                */
/* ------------------------------------------------------------------ */

export interface PremiumPageHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function PremiumPageHeader({ title, subtitle, action }: PremiumPageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action && <div className="self-start sm:self-center">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium dialog header                                              */
/* ------------------------------------------------------------------ */

export interface PremiumDialogHeaderProps {
  title: string;
  description?: string;
}

export function PremiumDialogHeader({ title, description }: PremiumDialogHeaderProps) {
  return (
    <div>
      <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium toast                                                      */
/* ------------------------------------------------------------------ */

export interface PremiumToastProps {
  type: "success" | "error" | "warning" | "info";
  title: string;
  description?: string;
}

export function PremiumToast({ type, title, description }: PremiumToastProps) {
  const toneConfig: Record<string, { variant: string; icon: React.ElementType }> = {
    success: { variant: "success", icon: ShieldCheck },
    error: { variant: "destructive", icon: X },
    warning: { variant: "warning", icon: Zap },
    info: { variant: "primary", icon: Calendar },
  };
  const config = toneConfig[type];
  const Icon = config.icon;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border p-4 shadow-lg transition-all duration-200 animate-in slide-in-from-right",
        type === "success" ? "border-success bg-success/10" : "",
        type === "error" ? "border-destructive bg-destructive/10" : "",
        type === "warning" ? "border-warning bg-warning/10" : "",
        type === "info" ? "border-primary bg-primary/10" : "",
      )}
    >
      <div
        className={`flex h-8 w-8 items-center justify-center rounded-full ${toneConfig[type].variant === "success" ? "bg-success text-success-foreground" : toneConfig[type].variant === "error" ? "bg-destructive text-destructive-foreground" : toneConfig[type].variant === "warning" ? "bg-warning text-warning-foreground" : "bg-primary text-primary-foreground"}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Premium product image                                              */
/* ------------------------------------------------------------------ */

interface PremiumProductImageProps {
  src: string | undefined;
  alt: string;
  aspect?: "square" | "portrait" | "landscape";
  loading?: "eager" | "lazy";
  className?: string;
  priority?: boolean;
}

export function PremiumProductImage({
  src,
  alt,
  aspect = "square",
  loading = "eager",
  className,
  priority = false,
}: PremiumProductImageProps) {
  const aspectRatios: Record<string, string> = {
    square: "aspect-[1/1]",
    portrait: "aspect-[4/5]",
    landscape: "aspect-[16/9]",
  };

  return (
    <div
      className={cn("relative overflow-hidden rounded-xl bg-[#F7F5F0]/80", aspectRatios[aspect])}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          width={aspect === "portrait" ? 400 : aspect === "landscape" ? 800 : 400}
          height={aspect === "portrait" ? 500 : aspect === "landscape" ? 450 : 400}
          className={cn(
            "h-full w-full object-contain object-center transition-opacity duration-300",
            priority ? "opacity-100" : "opacity-0 animate-in fade-in",
            className,
          )}
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            if (!target.dataset.triedFallback) {
              target.dataset.triedFallback = "true";
              target.src = "/images/placeholders/product.jpg";
              target.alt = "Image currently unavailable";
            }
          }}
        />
      ) : (
        <div
          className="h-full w-full flex flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground p-4 text-center"
          aria-label="Image currently unavailable"
        >
          <PackageIcon className="h-6 w-6 opacity-50" />
          <span>Image currently unavailable</span>
        </div>
      )}
    </div>
  );
}

function PackageIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M21 10V4a1 1 0 0 0-1-1h-9l-4 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1z" />
      <path d="M22 4l-4.59 4.59a1 1 0 0 1-1.41 0L13 5.41 9.59 9h-1.18l-4.59 4.59A1 1 0 0 1 2 15v-6a1 1 0 0 1 1-1h8l4-4z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Motion components                                                  */
/* ------------------------------------------------------------------ */

interface MotionWrapperProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function MotionWrapper({ children, className, delay = 0 }: MotionWrapperProps) {
  return (
    <div className={cn("animate-in fade-in", delay > 0 && `animation-delay: ${delay}s`, className)}>
      {children}
    </div>
  );
}

interface DialogMotionProps {
  children: React.ReactNode;
  className?: string;
}

export function DialogMotion({ children, className }: DialogMotionProps) {
  return (
    <div className={cn("animate-in slide-in-from-right fade-in duration-300 ease-out", className)}>
      {children}
    </div>
  );
}

interface SheetMotionProps {
  children: React.ReactNode;
  className?: string;
}

export function SheetMotion({ children, className }: SheetMotionProps) {
  return (
    <div className={cn("animate-in slide-in-from-left fade-in duration-300 ease-out", className)}>
      {children}
    </div>
  );
}

interface WishlistButtonProps {
  isInWishlist: boolean;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

export function WishlistButton({
  isInWishlist,
  onClick,
  disabled,
  className,
}: WishlistButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "transition-all duration-300",
        isInWishlist ? "text-accent scale-105" : "text-muted-foreground",
        className,
      )}
      aria-label={isInWishlist ? "Remove from wishlist" : "Add to wishlist"}
    >
      <Heart
        className={cn(
          "h-4 w-4 transition-all duration-300",
          isInWishlist ? "fill-accent text-accent scale-110" : "",
        )}
      />
      {isInWishlist ? "Saved" : "Save to wishlist"}
    </Button>
  );
}

interface CartQuantityBadgeProps {
  count: number;
  className?: string;
}

export function CartQuantityBadge({ count, className }: CartQuantityBadgeProps) {
  return (
    <span
      className={cn(
        "absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold text-secondary-foreground animate-pulse",
        className,
      )}
    >
      {count}
    </span>
  );
}

interface AddToCartButtonProps {
  onClick: () => void;
  disabled?: boolean;
  isPending?: boolean;
  className?: string;
}

export function AddToCartButton({ onClick, disabled, isPending, className }: AddToCartButtonProps) {
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      onClick={onClick}
      disabled={disabled || isPending}
      className={cn("flex-1 gap-2 transition-all duration-200 active:scale-95", className)}
    >
      <ShoppingCart className="h-4 w-4" />
      {isPending ? "Adding…" : "Add to cart"}
    </Button>
  );
}

/* ------------------------------------------------------------------ */
/* Premium table toolbar                                              */
/* ------------------------------------------------------------------ */

export interface PremiumTableToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  actions?: React.ReactNode;
}

export function PremiumTableToolbar({
  searchValue,
  onSearchChange,
  actions,
}: PremiumTableToolbarProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
      <div className="flex-1 max-w-sm">
        <PremiumSearch value={searchValue} onChange={onSearchChange} />
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
