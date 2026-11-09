import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Star,
  ShoppingCart,
  Truck,
  ShieldCheck,
  RefreshCw,
  Heart,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ImagePlus,
  X,
  Zap,
  BadgeCheck,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { productsApi } from "@/lib/api/products";
import { cartApi } from "@/lib/api/cart";
import { wishlistApi } from "@/lib/api/wishlist";
import { discountPercent, formatCurrency, formatDate } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { useAuth } from "@/lib/auth/AuthContext";
import { saveBuyNowIntent } from "@/lib/buyNow";
import { ProductGrid } from "@/components/products/ProductGrid";

export const Route = createFileRoute("/products_/$id")({
  component: ProductDetail,
});

interface SpecGroup {
  name: string;
  entries: [string, string][];
}

const SPEC_SEPARATORS = [" > ", " :: ", " / ", " — ", " | ", ": "];

function splitSpecKey(key: string): { group: string; label: string } {
  for (const separator of SPEC_SEPARATORS) {
    const index = key.indexOf(separator);
    if (index > 0) {
      const group = key.slice(0, index).trim();
      const label = key.slice(index + separator.length).trim();
      if (group && label) return { group, label };
    }
  }
  return { group: "Specifications", label: key.trim() };
}

/**
 * Specifications are seller-defined key/value JSON. We support:
 * - nested objects (`{ "Display": { "Size": "6.5 inch" } }`) -> sections
 * - flat keys with a prefix (`"Display > Size"`) -> sections
 * - plain flat keys -> a single "Specifications" section
 * Empty values/groups are omitted, so no blank sections are rendered.
 */
function parseSpecs(raw: string | null | undefined): SpecGroup[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object") return [];

  const groups = new Map<string, [string, string][]>();

  const add = (group: string, label: string, value: unknown) => {
    let text: string;
    if (typeof value === "string") text = value.trim();
    else if (typeof value === "number" || typeof value === "boolean") text = String(value);
    else if (Array.isArray(value)) text = value.map(String).join(", ").trim();
    else if (value && typeof value === "object") text = JSON.stringify(value);
    else text = "";
    if (!text) return;
    const name = group.trim() || "Specifications";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push([label.trim() || name, text]);
  };

  const walk = (entries: Record<string, unknown>, prefix?: string) => {
    for (const [key, value] of Object.entries(entries)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        walk(value as Record<string, unknown>, prefix ? `${prefix} > ${key}` : key);
      } else if (prefix) {
        add(prefix, key, value);
      } else {
        const { group, label } = splitSpecKey(key);
        add(group, label, value);
      }
    }
  };

  if (Array.isArray(parsed)) {
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      add(String(r.group ?? "Specifications"), String(r.label ?? r.key ?? ""), r.value);
    }
  } else {
    walk(parsed as Record<string, unknown>);
  }

  return [...groups.entries()]
    .filter(([, entries]) => entries.length > 0)
    .map(([name, entries]) => ({ name, entries }));
}

const REVIEW_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const REVIEW_IMAGE_LIMIT = 5;
const REVIEW_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

interface PendingReviewImage {
  file: File;
  preview: string;
}

function ProductDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState(1);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewImages, setReviewImages] = useState<PendingReviewImage[]>([]);
  const reviewFileRef = useRef<HTMLInputElement>(null);
  const reviewImagesRef = useRef<PendingReviewImage[]>([]);
  reviewImagesRef.current = reviewImages;

  const product = useQuery({ queryKey: ["product", id], queryFn: () => productsApi.get(id) });
  const reviews = useQuery({ queryKey: ["reviews", id], queryFn: () => productsApi.reviews(id) });
  const related = useQuery({ queryKey: ["related", id], queryFn: () => productsApi.related(id) });
  const wishlist = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => wishlistApi.get(),
    enabled: !!user,
  });

  const specGroups = useMemo(
    () => parseSpecs(product.data?.specifications),
    [product.data?.specifications],
  );

  useEffect(() => {
    setActiveImage(0);
    setQty(1);
    setVariantId(null);
  }, [id]);

  useEffect(
    () => () => {
      for (const image of reviewImagesRef.current) URL.revokeObjectURL(image.preview);
    },
    [],
  );

  const gallery = useMemo(() => {
    const p = product.data;
    if (!p) return [];
    const sorted = [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    const urls = sorted.map((image) => image.url);
    if (urls.length === 0 && p.image_url) urls.push(p.image_url);
    return urls.map((url) => resolveImageUrl(url) ?? url);
  }, [product.data]);

  const safeImageIndex = Math.min(activeImage, Math.max(0, gallery.length - 1));
  const currentImage = gallery[safeImageIndex];

  const showImage = (index: number) => {
    if (gallery.length === 0) return;
    setActiveImage((index + gallery.length) % gallery.length);
  };

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") showImage(safeImageIndex - 1);
      if (event.key === "ArrowRight") showImage(safeImageIndex + 1);
      if (event.key === "Escape") setLightbox(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightbox, safeImageIndex, gallery.length]);

  const addToCart = useMutation({
    mutationFn: () => cartApi.add(id, qty),
    onSuccess: () => {
      toast.success("Added to cart");
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not add to cart"),
  });

  const buyNow = useMutation({
    mutationFn: () => cartApi.buyNow(id, qty),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      navigate({ to: "/checkout" });
    },
    onError: (e: Error) => toast.error(e.message || "Could not start checkout"),
  });

  const toggleWishlist = useMutation({
    mutationFn: () => {
      const inWishlist = wishlist.data?.items.some((i) => i.product_id === id) ?? false;
      return inWishlist ? wishlistApi.remove(id) : wishlistApi.add(id);
    },
    onSuccess: () => {
      const inWishlist = wishlist.data?.items.some((i) => i.product_id === id) ?? false;
      toast.success(inWishlist ? "Removed from wishlist" : "Saved to wishlist");
      qc.invalidateQueries({ queryKey: ["wishlist"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submitReview = useMutation({
    mutationFn: async () => {
      const imageUrls: string[] = [];
      for (const image of reviewImages) {
        imageUrls.push(await productsApi.uploadReviewImage(id, image.file));
      }
      return productsApi.addReview(id, {
        rating: reviewRating,
        comment: reviewComment.trim() || null,
        image_urls: imageUrls,
      });
    },
    onSuccess: () => {
      toast.success("Review submitted for moderation");
      for (const image of reviewImages) URL.revokeObjectURL(image.preview);
      setReviewImages([]);
      setReviewComment("");
      setReviewRating(5);
      qc.invalidateQueries({ queryKey: ["reviews", id] });
      qc.invalidateQueries({ queryKey: ["product", id] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addReviewImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = REVIEW_IMAGE_LIMIT - reviewImages.length;
    if (remaining <= 0) {
      toast.error("A review can have at most 5 images");
      return;
    }
    const accepted: PendingReviewImage[] = [];
    for (const file of Array.from(files).slice(0, remaining)) {
      if (!REVIEW_IMAGE_TYPES.includes(file.type)) {
        toast.error(`${file.name}: use JPEG, PNG or WebP`);
        continue;
      }
      if (file.size > REVIEW_IMAGE_MAX_BYTES) {
        toast.error(`${file.name}: image must be 5 MB or smaller`);
        continue;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }
    if (accepted.length > 0) setReviewImages((prev) => [...prev, ...accepted]);
  };

  const removeReviewImage = (index: number) => {
    setReviewImages((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.preview);
      return next;
    });
  };

  if (product.isLoading) {
    return (
      <AppShell>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-2 lg:px-8">
          <Skeleton className="aspect-square rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!product.data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <h1 className="text-2xl font-semibold">Product not found</h1>
        </div>
      </AppShell>
    );
  }

  const p = product.data;
  const activeVariants = p.variants.filter((v) => v.is_active && v.stock > 0);
  const selectedVariant = activeVariants.find((v) => v.id === variantId) ?? null;
  const price = selectedVariant?.price_override ?? p.price;
  const mrp = p.mrp != null && p.mrp > p.price ? p.mrp : null;
  // Derive from the effective (possibly variant) price so the badge never
  // contradicts the displayed amount.
  const percent = discountPercent(price, mrp);
  const stock = selectedVariant ? selectedVariant.stock : p.stock;
  const displaySku = selectedVariant?.sku ?? p.sku;

  const inWishlist = wishlist.data?.items.some((i) => i.product_id === id) ?? false;
  const alreadyReviewed =
    !!user && (reviews.data?.some((r) => r.user_id === user.id && r.product_id === id) ?? false);
  const canBuy = stock > 0;

  const handleAdd = () => {
    if (!user) {
      toast.info("Sign in to add items to your cart");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    addToCart.mutate();
  };

  const handleBuyNow = () => {
    if (!canBuy) return;
    if (!user) {
      saveBuyNowIntent({ product_id: id, quantity: qty, return_to: `/products/${id}` });
      toast.info("Sign in to continue with Buy now");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    buyNow.mutate();
  };

  const handleWishlist = () => {
    if (!user) {
      toast.info("Sign in to save items to your wishlist");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    toggleWishlist.mutate();
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <div className="group relative overflow-hidden rounded-2xl border border-border/60 bg-muted">
              {currentImage ? (
                <button
                  type="button"
                  onClick={() => setLightbox(true)}
                  className="block w-full cursor-zoom-in"
                  aria-label="View larger image"
                >
                  <img
                    src={currentImage}
                    alt={p.name}
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex aspect-square items-center justify-center text-sm text-muted-foreground">
                  No image
                </div>
              )}

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex - 1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-2 opacity-80 shadow-sm transition-opacity hover:opacity-100"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex + 1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-2 opacity-80 shadow-sm transition-opacity hover:opacity-100"
                    aria-label="Next image"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-background/85 px-2.5 py-1 text-xs font-medium">
                    {safeImageIndex + 1} / {gallery.length}
                  </span>
                </>
              )}

              {currentImage && (
                <span className="absolute right-2 top-2 rounded-full bg-background/85 p-2 opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                  <ZoomIn className="h-4 w-4" />
                </span>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {gallery.slice(0, 5).map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    className={`overflow-hidden rounded-lg border-2 transition-colors ${
                      i === safeImageIndex ? "border-accent" : "border-transparent"
                    }`}
                    aria-label={`Show image ${i + 1}`}
                  >
                    <img src={url} alt="" className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {p.category?.name}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className={inWishlist ? "text-accent" : "text-muted-foreground"}
                onClick={handleWishlist}
                disabled={toggleWishlist.isPending}
              >
                <Heart className={`mr-1.5 h-4 w-4 ${inWishlist ? "fill-accent" : ""}`} />
                {inWishlist ? "Saved" : "Save to wishlist"}
              </Button>
            </div>
            <h1 className="mt-2 font-display text-3xl font-semibold">{p.name}</h1>
            {p.brand?.name && (
              <div className="mt-1 text-sm text-muted-foreground">Brand · {p.brand.name}</div>
            )}
            {p.rating != null && (
              <div className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Star className="h-4 w-4 fill-accent text-accent" />
                {p.rating.toFixed(1)} · {p.review_count ?? 0} reviews
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-semibold">{formatCurrency(price)}</span>
              {mrp != null && (
                <span className="text-lg text-muted-foreground line-through">
                  {formatCurrency(mrp)}
                </span>
              )}
              {percent != null && mrp != null && (
                <Badge className="bg-accent/15 text-accent-foreground">{percent}% off</Badge>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {stock > 0 ? (
                <Badge variant="secondary" className="bg-accent/15 text-accent-foreground">
                  In stock · {stock} available
                </Badge>
              ) : (
                <Badge variant="destructive">Out of stock</Badge>
              )}
              {displaySku && (
                <span className="text-xs text-muted-foreground">SKU: {displaySku}</span>
              )}
            </div>

            {p.variants.length > 0 && (
              <div className="mt-6">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Options
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.variants
                    .filter((v) => v.is_active)
                    .map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVariantId(v.id)}
                        disabled={v.stock === 0}
                        className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                          v.id === variantId
                            ? "border-accent bg-accent/10 font-medium text-accent"
                            : v.stock === 0
                              ? "cursor-not-allowed border-border/40 opacity-50"
                              : "border-border/60 hover:border-accent/50"
                        }`}
                      >
                        {v.name}
                        {v.stock === 0 && " · sold out"}
                      </button>
                    ))}
                </div>
              </div>
            )}

            <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {p.description}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-md border border-input">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                  disabled={qty <= 1}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="w-10 text-center text-sm font-medium">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))}
                  className="px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                  disabled={!canBuy || qty >= stock}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
              <Button
                size="lg"
                variant="outline"
                className="flex-1 gap-2"
                onClick={handleAdd}
                disabled={!canBuy || addToCart.isPending}
              >
                <ShoppingCart className="h-4 w-4" />
                {addToCart.isPending ? "Adding…" : "Add to cart"}
              </Button>
              <Button
                size="lg"
                className="flex-1 gap-2"
                onClick={handleBuyNow}
                disabled={!canBuy || buyNow.isPending}
              >
                <Zap className="h-4 w-4" />
                {buyNow.isPending ? "Starting…" : "Buy now"}
              </Button>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground">
              <div className="flex flex-col items-center gap-1 text-center">
                <Truck className="h-4 w-4 text-accent" /> Fast shipping
              </div>
              <div className="flex flex-col items-center gap-1 text-center">
                <ShieldCheck className="h-4 w-4 text-accent" /> Buyer protection
              </div>
              <div className="flex flex-col items-center gap-1 text-center">
                <RefreshCw className="h-4 w-4 text-accent" /> 30-day returns
              </div>
            </div>
          </div>
        </div>

        {specGroups.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-2xl font-semibold">Product details</h2>
            <div className="mt-6 space-y-4">
              {specGroups.map((group) => (
                <div
                  key={group.name}
                  className="overflow-hidden rounded-2xl border border-border/60 bg-card"
                >
                  <h3 className="border-b border-border/60 bg-muted/30 px-4 py-3 text-sm font-semibold">
                    {group.name}
                  </h3>
                  <table className="w-full divide-y divide-border/60 text-sm">
                    <tbody>
                      {group.entries.map(([key, value], index) => (
                        <tr key={`${key}-${index}`} className="divide-x divide-border/60">
                          <th className="w-1/3 bg-muted/20 px-4 py-3 text-left font-medium">
                            {key}
                          </th>
                          <td className="px-4 py-3 text-muted-foreground">{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-16">
          <h2 className="font-display text-2xl font-semibold">Customer reviews</h2>
          {user && !alreadyReviewed && (
            <div className="mt-6 rounded-2xl border border-border/60 bg-card p-5">
              <div className="flex flex-wrap items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReviewRating(i + 1)}
                    aria-label={`${i + 1} stars`}
                    className="p-0.5"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        i < reviewRating ? "fill-accent text-accent" : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-sm text-muted-foreground">{reviewRating} / 5</span>
              </div>
              <Textarea
                rows={3}
                className="mt-3"
                placeholder="Share your experience (optional)…"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {reviewImages.map((image, index) => (
                  <div
                    key={image.preview}
                    className="group relative h-16 w-16 overflow-hidden rounded-lg border border-border/60"
                  >
                    <img src={image.preview} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeReviewImage(index)}
                      className="absolute right-0.5 top-0.5 rounded-full bg-background/90 p-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label="Remove image"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {reviewImages.length < REVIEW_IMAGE_LIMIT && (
                  <button
                    type="button"
                    onClick={() => reviewFileRef.current?.click()}
                    className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-[10px] text-muted-foreground hover:border-accent/60"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Add photo
                  </button>
                )}
                <input
                  ref={reviewFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addReviewImages(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Optional: add up to 5 JPEG, PNG or WebP images (5 MB each).
              </p>

              <Button
                size="sm"
                className="mt-3"
                disabled={submitReview.isPending}
                onClick={() => submitReview.mutate()}
              >
                {submitReview.isPending ? "Submitting…" : "Submit review"}
              </Button>
            </div>
          )}
          {user && alreadyReviewed && (
            <p className="mt-4 text-sm text-muted-foreground">
              You've already reviewed this product.
            </p>
          )}

          <div className="mt-6 space-y-4">
            {reviews.isLoading && <Skeleton className="h-24 w-full rounded-xl" />}
            {reviews.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">No reviews yet.</p>
            )}
            {reviews.data?.map((r) => (
              <div key={r.id} className="rounded-xl border border-border/60 bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium">
                    {r.user_name}
                    {r.is_verified && (
                      <span className="inline-flex items-center gap-1 text-xs text-accent">
                        <BadgeCheck className="h-3.5 w-3.5" /> Verified purchase
                      </span>
                    )}
                    {r.moderation_status && r.moderation_status !== "approved" && (
                      <Badge variant="outline" className="capitalize">
                        {r.moderation_status}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < r.rating ? "fill-accent text-accent" : "text-muted-foreground/30"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {r.comment && (
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                    {r.comment}
                  </p>
                )}
                {r.images && r.images.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.images.map((image) => {
                      const src = resolveImageUrl(image.url);
                      return src ? (
                        <img
                          key={image.id}
                          src={src}
                          alt="Review"
                          className="h-20 w-20 rounded-lg border border-border/60 object-cover"
                        />
                      ) : null;
                    })}
                  </div>
                )}
                <div className="mt-2 text-xs text-muted-foreground">{formatDate(r.created_at)}</div>
              </div>
            ))}
          </div>
        </section>

        {related.data && related.data.length > 0 && (
          <section className="mt-16">
            <h2 className="font-display text-2xl font-semibold">Related products</h2>
            <div className="mt-6">
              <ProductGrid products={related.data.slice(0, 4)} loading={related.isLoading} />
            </div>
          </section>
        )}
      </div>

      <Dialog open={lightbox} onOpenChange={setLightbox}>
        <DialogContent className="max-w-4xl border-0 bg-transparent p-0 shadow-none">
          <DialogTitle className="sr-only">{p.name}</DialogTitle>
          <div className="relative">
            {currentImage && (
              <img
                src={currentImage}
                alt={p.name}
                className="max-h-[85vh] w-full rounded-xl object-contain"
              />
            )}
            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => showImage(safeImageIndex - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => showImage(safeImageIndex + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow"
                  aria-label="Next image"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
