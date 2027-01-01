import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Heart, Package, RefreshCw, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AccountShell } from "@/components/account/AccountShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumBadge, PremiumProductImage } from "@/components/ui/premium";
import { wishlistApi } from "@/lib/api/wishlist";
import { formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";

export function WishlistView() {
  const qc = useQueryClient();
  const wishlist = useQuery({ queryKey: ["wishlist"], queryFn: () => wishlistApi.get() });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["wishlist"] });
    qc.invalidateQueries({ queryKey: ["cart"] });
  };

  const moveToCart = useMutation({
    mutationFn: ({ id, qty }: { id: string; qty: number }) => wishlistApi.moveToCart(id, qty),
    onSuccess: () => {
      toast.dismiss();
      toast.success("Moved to cart");
      invalidate();
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not move item to cart");
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => wishlistApi.remove(id),
    onSuccess: () => {
      toast.dismiss();
      toast.success("Removed from wishlist");
      qc.invalidateQueries({ queryKey: ["wishlist"] });
    },
    onError: (e: Error) => {
      toast.dismiss();
      toast.error(e.message || "Could not remove item");
    },
  });

  const items = wishlist.data?.items ?? [];

  return (
    <AccountShell
      title="Your wishlist"
      subtitle="Save products you love and move them to your cart when you're ready."
    >
      <div className="rounded-xl border border-border/60 bg-card p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-primary" />
            <h2 className="font-display text-lg font-semibold text-foreground">Saved items</h2>
            {!wishlist.isLoading && !wishlist.isError && (
              <span className="text-xs text-muted-foreground">
                ({items.length} {items.length === 1 ? "item" : "items"})
              </span>
            )}
          </div>
          <Link to="/products">
            <Button variant="outline" size="sm" className="min-h-[44px] text-xs">
              Browse products
            </Button>
          </Link>
        </div>

        {wishlist.isLoading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : wishlist.isError ? (
          <div
            role="alert"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Could not load your wishlist.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => wishlist.refetch()}
              className="min-h-[44px] gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
            <Heart className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-4 text-sm font-semibold text-foreground">Nothing saved yet.</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Save items you love by clicking the heart icon on any product.
            </p>
            <Link to="/products">
              <Button className="mt-5 min-h-[44px]">Browse products</Button>
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-3.5">
            {items.map((item) => {
              const p = item.product;
              const imageSrc = resolveImageUrl(p.image_url || p.images?.[0]?.url);
              const activeVariants = (p.variants ?? []).filter((v) => v.is_active);
              const hasVariants = activeVariants.length > 0;
              const isInactive = p.is_active === false;
              const isOutOfStock = hasVariants
                ? activeVariants.every((v) => v.stock <= 0)
                : p.stock <= 0;
              const showMrp = p.mrp != null && p.mrp > p.price;

              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-4 rounded-xl border border-border/60 bg-card p-4 shadow-xs sm:flex-row"
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">
                    <PremiumProductImage
                      src={imageSrc}
                      alt={p.name}
                      aspect="square"
                      loading="lazy"
                      className="h-full w-full"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        {(p.brand?.name || p.category?.name) && (
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                            {p.brand?.name || p.category?.name}
                          </p>
                        )}
                        <Link
                          to="/products/$id"
                          params={{ id: p.id }}
                          className="line-clamp-1 text-sm font-semibold text-foreground transition-colors hover:text-primary"
                        >
                          {p.name}
                        </Link>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isInactive && (
                          <PremiumBadge variant="destructive" size="sm">
                            Unavailable
                          </PremiumBadge>
                        )}
                        {!isInactive && isOutOfStock && (
                          <PremiumBadge variant="muted" size="sm">
                            Out of stock
                          </PremiumBadge>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {formatCurrency(p.price)}
                      </span>
                      {showMrp && (
                        <span className="text-xs text-muted-foreground line-through">
                          {formatCurrency(p.mrp!)}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                      {hasVariants && !isInactive && !isOutOfStock ? (
                        <Link to="/products/$id" params={{ id: p.id }}>
                          <Button size="sm" variant="outline" className="min-h-[44px] text-xs">
                            Select options
                          </Button>
                        </Link>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-[44px] gap-1.5 text-xs"
                          disabled={isInactive || isOutOfStock || moveToCart.isPending}
                          onClick={() => moveToCart.mutate({ id: p.id, qty: 1 })}
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          <span>{isInactive ? "Unavailable" : "Add to cart"}</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${p.name} from wishlist`}
                        onClick={() => remove.mutate(p.id)}
                        disabled={remove.isPending}
                        className="min-h-[44px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
            <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
              <Package className="h-3.5 w-3.5" />
              <span>Items moved to your cart reflect current server pricing and availability.</span>
            </div>
          </div>
        )}
      </div>
    </AccountShell>
  );
}
