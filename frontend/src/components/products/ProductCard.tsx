import * as React from "react";
import { Link } from "@tanstack/react-router";
import { Star, Heart, ArrowUpRight, Package, GitCompareArrows } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { PremiumBadge } from "@/components/ui/premium";
import { wishlistApi } from "@/lib/api/wishlist";
import { useAuth } from "@/lib/auth/AuthContext";
import { useCompare } from "@/lib/compare/useCompare";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  className?: string;
  priority?: boolean;
}

export function ProductCard({ product, className, priority = false }: ProductCardProps) {
  let user = null;
  try {
    const auth = useAuth();
    user = auth?.user ?? null;
  } catch {
    user = null;
  }
  const queryClient = useQueryClient();
  const { has: inCompare, toggle: toggleCompare } = useCompare();
  const compared = inCompare(product.id);

  const price = Number(product.price) || 0;
  const mrp = product.mrp != null && Number(product.mrp) > price ? Number(product.mrp) : null;
  const computedDiscount = mrp != null ? Math.round(((mrp - price) / mrp) * 100) : null;
  const discountPct = computedDiscount != null && computedDiscount > 0 ? computedDiscount : null;

  // Real images from backend record
  const sortedImages = React.useMemo(
    () => [...(product.images ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [product.images],
  );
  const primaryImgUrl = product.image_url || sortedImages[0]?.url || null;
  const secondaryImgUrl =
    sortedImages.find((img) => img.url && img.url !== primaryImgUrl)?.url || null;

  const [isHovered, setIsHovered] = React.useState(false);
  const [imgFailed, setImgFailed] = React.useState(false);

  const activeImgUrl = isHovered && secondaryImgUrl ? secondaryImgUrl : primaryImgUrl;
  const imageSrc = resolveImageUrl(activeImgUrl);

  React.useEffect(() => {
    setImgFailed(false);
  }, [imageSrc]);

  const stock = product.stock ?? 0;
  const isOutOfStock = stock <= 0;
  const isOnSale = mrp != null && discountPct != null;
  const hasGenuineRating =
    product.rating != null &&
    Number(product.rating) > 0 &&
    product.review_count != null &&
    product.review_count > 0;

  // Wishlist state and mutation
  const wishlistQuery = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => wishlistApi.get(),
    enabled: !!user,
    staleTime: 60_000,
  });

  const inWishlist = Boolean(
    wishlistQuery.data?.items?.some(
      (i) => i.product_id === product.id || i.product?.id === product.id,
    ),
  );

  const wishlistMutation = useMutation({
    mutationFn: () => (inWishlist ? wishlistApi.remove(product.id) : wishlistApi.add(product.id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      toast.success(inWishlist ? "Removed from wishlist" : "Added to wishlist");
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to update wishlist";
      toast.error(message);
    },
  });

  const handleWishlistToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.error("Please sign in to save items to your wishlist");
      return;
    }
    wishlistMutation.mutate();
  };

  const handleCompareToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = toggleCompare(product.id);
    if (res.reason) {
      toast.error(res.reason);
      return;
    }
    toast.success(res.active ? "Added to comparison" : "Removed from comparison");
  };

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-slate-900/6 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {/* Discreet wishlist & compare buttons as siblings of Link (no nested interactive elements) */}
      <div className="absolute right-2.5 top-2.5 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleWishlistToggle}
          aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={inWishlist}
          disabled={wishlistMutation.isPending}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full bg-background/90 backdrop-blur-xs border border-border/50 text-muted-foreground shadow-sm transition-all hover:bg-background hover:text-foreground hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer motion-reduce:transition-none",
            inWishlist && "text-rose-500 hover:text-rose-600",
          )}
        >
          <Heart
            className={cn("h-4 w-4", inWishlist && "fill-rose-500 text-rose-500")}
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          onClick={handleCompareToggle}
          aria-label={
            compared
              ? `Remove ${product.name} from comparison`
              : `Add ${product.name} to comparison`
          }
          aria-pressed={compared}
          title={compared ? "In comparison (click to remove)" : "Compare product"}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full bg-background/90 backdrop-blur-xs border border-border/50 text-muted-foreground shadow-sm transition-all hover:bg-background hover:text-foreground hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer motion-reduce:transition-none",
            compared &&
              "border-primary/60 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
          )}
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <Link
        to="/products/$id"
        params={{ id: product.id }}
        className="flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary rounded-2xl"
      >
        {/* Image Frame (4:5 portrait, reserved dimensions, warm-neutral surface) */}
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F7F5F0]">
          {imageSrc && !imgFailed ? (
            <img
              src={imageSrc}
              alt={product.name}
              loading={priority ? "eager" : "lazy"}
              decoding={priority ? "sync" : "async"}
              fetchPriority={priority ? "high" : "auto"}
              width={400}
              height={500}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-contain object-center p-3 transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-xs text-muted-foreground"
              aria-label="Image currently unavailable"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-border/80 bg-background/70">
                <Package className="h-5 w-5 opacity-45" aria-hidden="true" />
              </div>
              <span className="font-medium text-foreground/75">Image currently unavailable</span>
              <span className="text-[10px] text-muted-foreground/80">Photo pending upload</span>
            </div>
          )}

          {/* Subtle top-left badge overlay (genuine discount or out-of-stock only) */}
          {(isOnSale || isOutOfStock) && (
            <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col gap-1">
              {isOnSale && (
                <PremiumBadge
                  variant="destructive"
                  size="sm"
                  className="font-bold shadow-xs tracking-wide"
                >
                  {discountPct}% OFF
                </PremiumBadge>
              )}
              {isOutOfStock && (
                <PremiumBadge
                  variant="muted"
                  size="sm"
                  className="bg-background/92 text-destructive font-semibold border-border/60"
                >
                  Out of stock
                </PremiumBadge>
              )}
            </div>
          )}
        </div>

        {/* Clean Information Area */}
        <div className="flex flex-1 flex-col p-3.5 sm:p-4">
          {/* Brand / Category Eyebrow + Genuine Rating */}
          <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
            <span className="font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
              {product.brand?.name || product.category?.name || "Marketplace"}
            </span>
            {hasGenuineRating && (
              <span
                className="flex items-center gap-0.5 font-semibold text-foreground shrink-0"
                aria-label={`Rated ${Number(product.rating).toFixed(1)} out of 5 from ${product.review_count} reviews`}
              >
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                <span>{Number(product.rating).toFixed(1)}</span>
                <span className="text-[10px] font-normal text-muted-foreground">
                  ({product.review_count})
                </span>
              </span>
            )}
          </div>

          {/* Product Title */}
          <div className="flex items-start justify-between gap-1.5">
            <h3 className="line-clamp-2 text-sm font-semibold text-foreground leading-snug group-hover:text-primary transition-colors">
              {product.name}
            </h3>
            <ArrowUpRight
              aria-hidden="true"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/0 transition-all duration-200 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
            />
          </div>

          {/* Real Seller Attribution (only when returned by backend) */}
          {product.seller_name && (
            <p className="mt-1 text-[11px] text-muted-foreground truncate">
              Sold by <span className="font-medium text-foreground/80">{product.seller_name}</span>
            </p>
          )}

          {/* Price, Valid MRP & Genuine Savings */}
          <div className="mt-auto pt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-display text-base font-bold tracking-tight text-foreground">
              {formatCurrency(price)}
            </span>
            {mrp != null && (
              <span className="text-xs text-muted-foreground line-through">
                {formatCurrency(mrp)}
              </span>
            )}
            {discountPct != null && (
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                {discountPct}% off
              </span>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
}
