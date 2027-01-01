import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  Tag,
  X,
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PremiumBadge, PriceTag, PremiumProductImage } from "@/components/ui/premium";
import { RequireAuth } from "@/lib/auth/RequireAuth";
import { useCart } from "@/hooks/useCart";
import { cartApi } from "@/lib/api/cart";
import { formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";

export const Route = createFileRoute("/cart")({
  component: () => (
    <RequireAuth>
      <CartPage />
    </RequireAuth>
  ),
});

function CartPage() {
  const cart = useCart();
  const qc = useQueryClient();
  const [couponInput, setCouponInput] = useState("");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["cart"] });
    qc.invalidateQueries({ queryKey: ["products"] });
  };

  const updateQty = useMutation({
    mutationFn: ({ id, variantId, qty }: { id: string; variantId?: string | null; qty: number }) =>
      cartApi.update(id, qty, variantId),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: ({ id, variantId }: { id: string; variantId?: string | null }) =>
      cartApi.remove(id, variantId),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const applyCoupon = useMutation({
    mutationFn: () => cartApi.applyCoupon(couponInput.trim()),
    onSuccess: () => {
      toast.success("Coupon applied");
      setCouponInput("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeCoupon = useMutation({
    mutationFn: () => cartApi.removeCoupon(),
    onSuccess: () => {
      toast.info("Coupon removed");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalItemCount = useMemo(() => {
    if (!cart.data?.items) return 0;
    return cart.data.items.reduce((acc, item) => acc + item.quantity, 0);
  }, [cart.data?.items]);

  const hasStockErrors = useMemo(() => {
    if (!cart.data?.items) return false;
    return cart.data.items.some((item) => {
      const stock = item.variant?.stock ?? item.product.stock;
      return stock <= 0 || item.quantity > stock;
    });
  }, [cart.data?.items]);

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-2xl font-semibold sm:text-3xl text-foreground">
              Your Cart
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {cart.isLoading
                ? "Checking your items…"
                : `${totalItemCount} ${totalItemCount === 1 ? "item" : "items"} selected for purchase`}
            </p>
          </div>
          <Link to="/products">
            <Button variant="outline" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" /> Continue Shopping
            </Button>
          </Link>
        </div>

        {cart.isLoading ? (
          <div className="mt-8">
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="flex gap-4 animate-pulse rounded-xl border border-border/60 p-4"
                >
                  <div className="h-24 w-24 rounded-xl bg-muted" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : !cart.data || cart.data.items.length === 0 ? (
          <div className="mt-12 rounded-xl border border-dashed border-border bg-muted/20 p-12 sm:p-16 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground/60" />
            <h3 className="mt-4 text-base font-semibold text-foreground">Your cart is empty</h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
              Explore our marketplace products and add items to your cart to begin checkout.
            </p>
            <Link to="/products">
              <Button className="mt-6 gap-2">
                <ArrowLeft className="h-4 w-4" /> Discover Products
              </Button>
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
            <div className="space-y-3">
              {cart.data.items.map((item) => {
                const p = item.product;
                const price = item.unit_price ?? item.variant?.price_override ?? p.price;
                const availableStock = item.variant?.stock ?? p.stock;
                const isOutOfStock = availableStock <= 0;
                const exceedsStock = availableStock > 0 && item.quantity > availableStock;
                const imageSrc = resolveImageUrl(p.image_url || p.images?.[0]?.url);

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col sm:flex-row gap-4 rounded-xl border p-4 shadow-xs transition-colors bg-card ${
                      isOutOfStock || exceedsStock
                        ? "border-destructive/60 bg-destructive/5"
                        : "border-border/60"
                    }`}
                  >
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-muted self-start">
                      <PremiumProductImage
                        src={imageSrc}
                        alt={p.name}
                        aspect="square"
                        loading="lazy"
                        className="h-full w-full"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to="/products/$id"
                            params={{ id: p.id }}
                            className="text-sm font-medium text-foreground hover:text-primary transition-colors line-clamp-1"
                          >
                            {p.name}
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                            onClick={() => remove.mutate({ id: p.id, variantId: item.variant_id })}
                            disabled={remove.isPending}
                            aria-label={`Remove ${p.name} from cart`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>

                        {item.variant ? (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground bg-muted/60 px-2 py-0.5 rounded">
                              {item.variant.name}
                            </span>
                            {item.variant.sku && (
                              <span className="font-mono text-[11px]">SKU: {item.variant.sku}</span>
                            )}
                          </div>
                        ) : (
                          p.sku && (
                            <div className="mt-0.5 text-[11px] text-muted-foreground font-mono">
                              SKU: {p.sku}
                            </div>
                          )
                        )}

                        <div className="mt-1.5 flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {formatCurrency(price)}
                          </span>
                          {p.mrp != null && p.mrp > price && (
                            <span className="text-xs text-muted-foreground line-through">
                              {formatCurrency(p.mrp)}
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground">each</span>
                        </div>

                        {/* Stock alerts */}
                        {isOutOfStock ? (
                          <div className="mt-2 flex items-center gap-1.5 text-xs text-destructive font-medium">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Out of stock — please
                            remove to proceed
                          </div>
                        ) : exceedsStock ? (
                          <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Only {availableStock}{" "}
                            available — please reduce quantity
                          </div>
                        ) : availableStock <= 3 ? (
                          <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                            Only {availableStock} left in stock
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-3 flex items-center justify-between pt-2 border-t border-border/40">
                        <div className="flex items-center rounded-lg border border-input">
                          <button
                            className="px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-40 transition-colors"
                            disabled={updateQty.isPending || item.quantity <= 1}
                            onClick={() =>
                              updateQty.mutate({
                                id: p.id,
                                variantId: item.variant_id,
                                qty: Math.max(1, item.quantity - 1),
                              })
                            }
                            aria-label={`Decrease quantity of ${p.name}`}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-10 text-center text-xs font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            className="px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-40 transition-colors"
                            disabled={
                              updateQty.isPending ||
                              (availableStock != null && item.quantity >= availableStock)
                            }
                            onClick={() =>
                              updateQty.mutate({
                                id: p.id,
                                variantId: item.variant_id,
                                qty: item.quantity + 1,
                              })
                            }
                            aria-label={`Increase quantity of ${p.name}`}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Line total:</span>
                          <PriceTag price={price * item.quantity} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sidebar Summary */}
            <aside className="h-fit space-y-5 rounded-xl border border-border/60 bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-border/50 pb-3">
                <h2 className="font-display text-lg font-semibold">Order summary</h2>
                <PremiumBadge variant="secondary" size="sm">
                  {totalItemCount} {totalItemCount === 1 ? "Item" : "Items"}
                </PremiumBadge>
              </div>

              {/* Coupon section */}
              {cart.data.coupon_code ? (
                <div className="flex items-center justify-between rounded-xl border border-secondary/40 bg-secondary/10 px-3 py-2.5 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <Tag className="h-3.5 w-3.5 text-secondary" /> Coupon: {cart.data.coupon_code}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => removeCoupon.mutate()}
                    disabled={removeCoupon.isPending}
                    aria-label="Remove coupon"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Coupon code</Label>
                  <div className="flex gap-2">
                    <Input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="e.g. WELCOME10"
                      className="text-xs uppercase flex-1 h-9"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => applyCoupon.mutate()}
                      disabled={applyCoupon.isPending || !couponInput.trim()}
                      className="h-9 px-3 text-xs"
                    >
                      Apply
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs text-muted-foreground pt-1">
                <div className="flex justify-between">
                  <span>Items Subtotal</span>
                  <span className="font-medium text-foreground">
                    {formatCurrency(cart.data.subtotal)}
                  </span>
                </div>
                {(cart.data.discount_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-secondary font-medium">
                    <span>Coupon Discount</span>
                    <span>−{formatCurrency(cart.data.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span className="text-muted-foreground font-normal">
                    Calculated at checkout (from ₹39.00)
                  </span>
                </div>
                <div className="mt-4 flex justify-between border-t border-border/60 pt-3 text-sm font-semibold text-foreground">
                  <span>Cart Total (before shipping & tax)</span>
                  <span>{formatCurrency(cart.data.total)}</span>
                </div>
              </div>

              {hasStockErrors && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Some items in your cart exceed available stock. Adjust quantities to continue.
                  </span>
                </div>
              )}

              <Link to="/checkout" className={hasStockErrors ? "pointer-events-none" : ""}>
                <Button className="w-full" size="lg" disabled={hasStockErrors}>
                  Proceed to Checkout
                </Button>
              </Link>

              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 space-y-1.5 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Truck className="h-3.5 w-3.5 text-primary" /> Delivery options available
                </div>
                <p>
                  Standard (₹39), Express (₹89), and Priority (₹149) with delivery time estimates at
                  checkout.
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}
