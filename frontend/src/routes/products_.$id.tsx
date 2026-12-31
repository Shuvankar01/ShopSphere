import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Star,
  Truck,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ImagePlus,
  X,
  BadgeCheck,
  Zap,
  ThumbsUp,
  Flag,
  MessageSquare,
  CornerDownRight,
  Send,
  AlertCircle,
  Store,
  Share2,
  GitCompareArrows,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PremiumBadge,
  PriceTag,
  PremiumSectionHeader,
  PremiumEmptyState,
  PremiumProductImage,
  WishlistButton,
  AddToCartButton,
} from "@/components/ui/premium";
import { productsApi } from "@/lib/api/products";
import { cartApi } from "@/lib/api/cart";
import { wishlistApi } from "@/lib/api/wishlist";
import { discountPercent, formatCurrency, formatDate } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { useAuth } from "@/lib/auth/AuthContext";
import { useCompare } from "@/lib/compare/useCompare";
import { saveBuyNowIntent } from "@/lib/buyNow";
import { getRecentlyViewedIds, recordRecentlyViewedId } from "@/lib/recentlyViewed";
import { ProductGrid } from "@/components/products/ProductGrid";
import type { Product, ProductVariant } from "@/lib/types";

export const Route = createFileRoute("/products_/$id")({
  head: () => ({
    meta: [
      { title: "Product Details — ShopSphere" },
      {
        name: "description",
        content:
          "View specifications, customer reviews, verified ratings, and order on ShopSphere.",
      },
      { property: "og:type", content: "product" },
    ],
  }),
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

function parseVariantAttributes(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const result: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" || typeof v === "number") {
          result[k] = String(v);
        }
      }
      return result;
    }
  } catch {
    // not valid JSON attributes
  }
  return {};
}

const REVIEW_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const REVIEW_IMAGE_LIMIT = 5;
const REVIEW_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

interface PendingReviewImage {
  file: File;
  preview: string;
}

export function ProductDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [qty, setQty] = useState(1);
  const [selectedAttributeValues, setSelectedAttributeValues] = useState<Record<string, string>>(
    {},
  );
  const [directVariantId, setDirectVariantId] = useState<string | null>(null);
  const [variantAttempted, setVariantAttempted] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewImages, setReviewImages] = useState<PendingReviewImage[]>([]);
  const [showAllSpecs, setShowAllSpecs] = useState(false);
  const [detailTab, setDetailTab] = useState<
    "specifications" | "description" | "warranty" | "manufacturer" | "additional"
  >("specifications");
  const { has: isInCompare, toggle: toggleCompare } = useCompare();
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const touchStartXRef = useRef<number | null>(null);
  const reviewFileRef = useRef<HTMLInputElement>(null);
  const reviewImagesRef = useRef<PendingReviewImage[]>([]);
  reviewImagesRef.current = reviewImages;

  const product = useQuery({ queryKey: ["product", id], queryFn: () => productsApi.get(id) });
  const reviews = useQuery({ queryKey: ["reviews", id], queryFn: () => productsApi.reviews(id) });
  const questions = useQuery({
    queryKey: ["questions", id],
    queryFn: () => productsApi.getQuestions(id),
  });
  const related = useQuery({ queryKey: ["related", id], queryFn: () => productsApi.related(id) });
  const moreProducts = useQuery({
    queryKey: ["products", "more-discovery", id],
    queryFn: () => productsApi.list({ sort: "newest", limit: 12 }),
  });
  const recentlyViewedQuery = useQuery({
    queryKey: ["products", "recently-viewed", recentIds],
    enabled: recentIds.length > 0,
    queryFn: async () => {
      const results = await Promise.allSettled(recentIds.map((rid) => productsApi.get(rid)));
      return results
        .filter((r): r is PromiseFulfilledResult<Product> => r.status === "fulfilled")
        .map((r) => r.value)
        .filter((item) => item.is_active && item.id !== id);
    },
  });
  const wishlist = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => wishlistApi.get(),
    enabled: !!user,
  });

  // Review interaction state
  const [reportModalReviewId, setReportModalReviewId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<
    "spam" | "inappropriate" | "fake" | "irrelevant" | "other"
  >("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [sellerReplyText, setSellerReplyText] = useState("");

  // Q&A state
  const [newQuestionText, setNewQuestionText] = useState("");
  const [answeringQuestionId, setAnsweringQuestionId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState("");

  const voteHelpful = useMutation({
    mutationFn: (reviewId: string) => productsApi.voteHelpful(reviewId),
    onSuccess: () => {
      toast.success("Marked as helpful");
      qc.invalidateQueries({ queryKey: ["reviews", id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not vote"),
  });

  const reportReview = useMutation({
    mutationFn: ({
      reviewId,
      reason,
      details,
    }: {
      reviewId: string;
      reason: "spam" | "inappropriate" | "fake" | "irrelevant" | "other";
      details?: string;
    }) => productsApi.reportReview(reviewId, reason, details),
    onSuccess: () => {
      toast.success("Review reported to moderators");
      setReportModalReviewId(null);
      setReportDetails("");
    },
    onError: (e: Error) => toast.error(e.message || "Could not report review"),
  });

  const submitSellerReply = useMutation({
    mutationFn: ({ reviewId, response }: { reviewId: string; response: string }) =>
      productsApi.replyReview(reviewId, response),
    onSuccess: () => {
      toast.success("Reply posted");
      setReplyingReviewId(null);
      setSellerReplyText("");
      qc.invalidateQueries({ queryKey: ["reviews", id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not post reply"),
  });

  const askQuestion = useMutation({
    mutationFn: (question: string) => productsApi.askQuestion(id, question),
    onSuccess: () => {
      toast.success("Question submitted!");
      setNewQuestionText("");
      qc.invalidateQueries({ queryKey: ["questions", id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not submit question"),
  });

  const answerQuestion = useMutation({
    mutationFn: ({ questionId, answer }: { questionId: string; answer: string }) =>
      productsApi.answerQuestion(questionId, answer),
    onSuccess: () => {
      toast.success("Answer posted!");
      setAnsweringQuestionId(null);
      setAnswerText("");
      qc.invalidateQueries({ queryKey: ["questions", id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not post answer"),
  });

  const specGroups = useMemo(
    () => parseSpecs(product.data?.specifications),
    [product.data?.specifications],
  );

  useEffect(() => {
    setActiveImage(0);
    setQty(1);
    setSelectedAttributeValues({});
    setDirectVariantId(null);
    setVariantAttempted(false);
    setShowAllSpecs(false);
    const priorIds = getRecentlyViewedIds().filter((rid) => rid !== id);
    setRecentIds(priorIds.slice(0, 6));
    recordRecentlyViewedId(id);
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

  const showImage = useCallback(
    (index: number) => {
      if (gallery.length === 0) return;
      setActiveImage((index + gallery.length) % gallery.length);
    },
    [gallery.length],
  );

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") showImage(safeImageIndex - 1);
      if (event.key === "ArrowRight") showImage(safeImageIndex + 1);
      if (event.key === "Escape") setLightbox(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, safeImageIndex, showImage]);

  const addToCart = useMutation({
    mutationFn: (variantId?: string | null) =>
      cartApi.add(id, qty, variantId !== undefined ? variantId : (selectedVariant?.id ?? null)),
    onSuccess: () => {
      toast.success("Added to cart");
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not add to cart"),
  });

  const buyNow = useMutation({
    mutationFn: (variantId?: string | null) =>
      cartApi.buyNow(id, qty, variantId !== undefined ? variantId : (selectedVariant?.id ?? null)),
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
      if (reviewRating === 0) {
        throw new Error("Please select a rating before submitting your review.");
      }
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
      setReviewRating(0);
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

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.data?.name ?? "ShopSphere",
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied to clipboard");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const p = product.data;

  // Variant analysis & multi-attribute discovery
  const {
    activeVariants,
    attributeMap,
    attributeKeys,
    hasAttributes,
    selectedVariant,
    requiresVariantSelection,
  } = useMemo(() => {
    if (!p) {
      return {
        activeVariants: [],
        attributeMap: new Map<string, string[]>(),
        attributeKeys: [],
        hasAttributes: false,
        selectedVariant: null as ProductVariant | null,
        requiresVariantSelection: false,
      };
    }
    const active = p.variants?.filter((v) => v.is_active) ?? [];
    if (active.length === 0) {
      return {
        activeVariants: [],
        attributeMap: new Map<string, string[]>(),
        attributeKeys: [],
        hasAttributes: false,
        selectedVariant: null,
        requiresVariantSelection: false,
      };
    }

    // Inspect if variants have structured attributes JSON
    const parsedAttrs = active.map((v) => ({
      variant: v,
      attrs: parseVariantAttributes(v.attributes),
    }));

    const allKeys = new Set<string>();
    parsedAttrs.forEach((pa) => {
      Object.keys(pa.attrs).forEach((k) => allKeys.add(k));
    });

    const attrKeys = Array.from(allKeys);
    const attrMap = new Map<string, string[]>();

    if (attrKeys.length > 0) {
      attrKeys.forEach((key) => {
        const valSet = new Set<string>();
        parsedAttrs.forEach((pa) => {
          if (pa.attrs[key]) valSet.add(pa.attrs[key]);
        });
        attrMap.set(key, Array.from(valSet));
      });

      // Find variant matching all selected attributes
      const allSelected = attrKeys.every((k) => selectedAttributeValues[k]);
      let resolvedVariant: ProductVariant | null = null;
      if (allSelected) {
        const match = parsedAttrs.find((pa) =>
          attrKeys.every((k) => pa.attrs[k] === selectedAttributeValues[k]),
        );
        resolvedVariant = match ? match.variant : null;
      }

      return {
        activeVariants: active,
        attributeMap: attrMap,
        attributeKeys: attrKeys,
        hasAttributes: true,
        selectedVariant: resolvedVariant,
        requiresVariantSelection: !resolvedVariant,
      };
    }

    // Fallback: simple flat variant list
    const found = directVariantId ? (active.find((v) => v.id === directVariantId) ?? null) : null;
    return {
      activeVariants: active,
      attributeMap: attrMap,
      attributeKeys: [],
      hasAttributes: false,
      selectedVariant: found,
      requiresVariantSelection: !found,
    };
  }, [p, selectedAttributeValues, directVariantId]);

  const moreDiscoveryItems = useMemo(() => {
    const exclude = new Set<string>([id, ...(related.data?.map((r) => r.id) ?? [])]);
    return (moreProducts.data?.items ?? []).filter((item) => !exclude.has(item.id)).slice(0, 4);
  }, [id, related.data, moreProducts.data]);

  const totalSpecRows = useMemo(
    () => specGroups.reduce((sum, g) => sum + g.entries.length, 0),
    [specGroups],
  );

  const visibleSpecGroups = useMemo(() => {
    if (showAllSpecs || totalSpecRows <= 6) return specGroups;
    let remaining = 6;
    const sliced: SpecGroup[] = [];
    for (const group of specGroups) {
      if (remaining <= 0) break;
      const take = group.entries.slice(0, remaining);
      if (take.length > 0) {
        sliced.push({ name: group.name, entries: take });
        remaining -= take.length;
      }
    }
    return sliced;
  }, [showAllSpecs, totalSpecRows, specGroups]);

  if (product.isLoading) {
    return (
      <AppShell>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-6 md:grid-cols-2 lg:px-8">
          <div className="space-y-4">
            <Skeleton className="aspect-square w-full rounded-2xl" />
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-5 w-1/4" />
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!p) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <PremiumEmptyState
            title="Product not found"
            description="The product you're looking for doesn't exist or has been removed."
            actionLabel="Browse catalog"
            actionHref="/products"
            icon={PackageIcon}
          />
        </div>
      </AppShell>
    );
  }

  // Price & Inventory derivations
  const price = selectedVariant?.price_override ?? p.price;
  // Product-level MRP is applied if greater than price; variants inherit unless price matches/exceeds
  const mrp = p.mrp != null && p.mrp > price ? p.mrp : null;
  const percent = discountPercent(price, mrp);
  const stock = selectedVariant ? selectedVariant.stock : p.stock;
  const displaySku = selectedVariant?.sku ?? p.sku;

  const inWishlist = wishlist.data?.items.some((i) => i.product_id === id) ?? false;
  const alreadyReviewed =
    !!user && (reviews.data?.some((r) => r.user_id === user.id && r.product_id === id) ?? false);
  const canBuy = stock > 0;

  const handleAdd = () => {
    if (activeVariants.length > 0 && requiresVariantSelection) {
      setVariantAttempted(true);
      toast.error("Please select an option before adding to cart");
      return;
    }
    if (!user) {
      toast.info("Sign in to add items to your cart");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    addToCart.mutate(selectedVariant?.id ?? null);
  };

  const handleBuyNow = () => {
    if (activeVariants.length > 0 && requiresVariantSelection) {
      setVariantAttempted(true);
      toast.error("Please select an option before continuing");
      return;
    }
    if (!canBuy) return;
    if (!user) {
      saveBuyNowIntent({
        product_id: id,
        variant_id: selectedVariant?.id ?? null,
        quantity: qty,
        return_to: `/products/${id}`,
      });
      toast.info("Sign in to continue with Buy now");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    buyNow.mutate(selectedVariant?.id ?? null);
  };

  const handleWishlist = () => {
    if (!user) {
      toast.info("Sign in to save items to your wishlist");
      navigate({ to: "/login", search: { redirect: `/products/${id}` } });
      return;
    }
    toggleWishlist.mutate();
  };

  const handleQuantityChange = (newQty: number) => {
    if (isNaN(newQty) || !isFinite(newQty)) {
      setQty(1);
      return;
    }
    const maxStock = Math.max(1, stock);
    const clamped = Math.min(Math.max(1, Math.floor(newQty)), maxStock);
    setQty(clamped);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8 pb-28 md:pb-12">
        {/* Compact Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link to="/" className="transition-colors hover:text-foreground font-medium">
            Home
          </Link>
          <ChevronRight className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />
          {p.category ? (
            <>
              <Link
                to="/products"
                search={{ category: p.category.slug || p.category.id }}
                className="transition-colors hover:text-foreground font-medium"
              >
                {p.category.name}
              </Link>
              <ChevronRight className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />
            </>
          ) : (
            <>
              <Link to="/products" className="transition-colors hover:text-foreground font-medium">
                Catalog
              </Link>
              <ChevronRight className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />
            </>
          )}
          <span
            className="truncate max-w-[200px] sm:max-w-xs font-semibold text-foreground"
            aria-current="page"
          >
            {p.name}
          </span>
        </nav>

        <div className="grid gap-10 md:grid-cols-2">
          {/* Image gallery */}
          <div className="md:sticky md:top-32 md:self-start">
            <div
              className="group relative overflow-hidden rounded-2xl border border-border/70 bg-[#F7F5F0] shadow-xs"
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current == null || gallery.length <= 1) return;
                const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
                touchStartXRef.current = null;
                if (Math.abs(delta) > 40) {
                  showImage(delta < 0 ? safeImageIndex + 1 : safeImageIndex - 1);
                }
              }}
            >
              {currentImage ? (
                <button
                  type="button"
                  onClick={() => setLightbox(true)}
                  className="block w-full cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-accent"
                  aria-label="View larger image"
                >
                  <PremiumProductImage
                    src={currentImage}
                    alt={p.name}
                    aspect="portrait"
                    loading="eager"
                    priority
                  />
                </button>
              ) : (
                <div
                  className="flex aspect-[4/5] flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground"
                  aria-label="Image currently unavailable"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-border bg-background/80">
                    <PackageIcon className="h-7 w-7 opacity-50" />
                  </div>
                  <div className="space-y-1 max-w-xs">
                    <p className="font-semibold text-foreground/85">Image currently unavailable</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Authentic product photographs have not been uploaded yet. Three required
                      gallery slots and one optional lifestyle slot are ready.
                    </p>
                  </div>
                  <div
                    className="mt-2 grid w-full max-w-sm grid-cols-4 gap-1.5"
                    aria-label="Planned gallery slots"
                  >
                    {["01 Main", "02 Alt", "03 Detail", "04 Life (opt)"].map((slot) => (
                      <div
                        key={slot}
                        className="rounded-lg border border-dashed border-border/80 bg-background/60 px-1 py-2 text-[10px] font-medium text-muted-foreground"
                      >
                        {slot}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex - 1)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 text-foreground shadow-sm transition-opacity hover:bg-background focus:outline-none focus:ring-2 focus:ring-accent"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex + 1)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 text-foreground shadow-sm transition-opacity hover:bg-background focus:outline-none focus:ring-2 focus:ring-accent"
                    aria-label="Next image"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background/90 px-3 py-1 text-xs font-medium text-foreground shadow-sm">
                    {safeImageIndex + 1} / {gallery.length}
                  </span>
                </>
              )}

              {currentImage && (
                <button
                  type="button"
                  onClick={() => setLightbox(true)}
                  className="absolute right-3 top-3 rounded-full bg-background/90 p-2 text-foreground opacity-90 shadow-sm transition-all hover:bg-background hover:scale-105"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              )}
            </div>

            {gallery.length > 1 && (
              <div
                className="mt-3.5 grid grid-cols-5 gap-2.5"
                role="group"
                aria-label="Thumbnail gallery"
              >
                {gallery.slice(0, 5).map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    className={`overflow-hidden rounded-xl border-2 transition-all focus:outline-none focus:ring-2 focus:ring-accent ${
                      i === safeImageIndex
                        ? "border-accent ring-2 ring-accent/30 shadow-xs"
                        : "border-border/60 hover:border-foreground/30 opacity-70 hover:opacity-100"
                    }`}
                    aria-label={`Show image ${i + 1} of ${gallery.length}`}
                    aria-pressed={i === safeImageIndex}
                  >
                    <PremiumProductImage
                      src={url}
                      alt={`Thumbnail ${i + 1} of ${p.name}`}
                      aspect="square"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product info & purchase panel */}
          <div className="flex flex-col min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {p.category && (
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {p.category.name}
                  </span>
                )}
                {p.brand?.name && (
                  <>
                    <span className="text-muted-foreground/40">•</span>
                    <span className="text-xs font-medium text-foreground">{p.brand.name}</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant={isInCompare(id) ? "default" : "ghost"}
                  size="sm"
                  className="h-8 gap-1 px-2.5 text-xs"
                  aria-pressed={isInCompare(id)}
                  onClick={() => {
                    const res = toggleCompare(id);
                    if (res.reason) {
                      toast.error(res.reason);
                      return;
                    }
                    toast.success(
                      res.active ? "Added to comparison workspace" : "Removed from comparison",
                    );
                  }}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isInCompare(id) ? "Compared" : "Compare"}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={handleShare}
                  aria-label="Share product"
                  title="Share product"
                >
                  <Share2 className="h-4 w-4" />
                </Button>
                <WishlistButton
                  isInWishlist={inWishlist}
                  onClick={handleWishlist}
                  disabled={toggleWishlist.isPending}
                />
              </div>
            </div>

            <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {p.name}
            </h1>

            {/* Rating badge & review count */}
            <div className="mt-3 flex items-center gap-3">
              {p.rating != null && p.rating > 0 ? (
                <div className="flex items-center gap-1.5 rounded-md bg-secondary/15 px-2.5 py-1 text-xs font-semibold text-secondary-foreground border border-secondary/20">
                  <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                  <span>{p.rating.toFixed(1)}</span>
                  <span className="text-muted-foreground font-normal">
                    ({p.review_count ?? 0} reviews)
                  </span>
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  No ratings yet · Be the first to review
                </div>
              )}
              {p.review_count && p.review_count > 0 ? (
                <a
                  href="#customer-reviews"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Read all {p.review_count} reviews
                </a>
              ) : null}
            </div>

            {/* Pricing block */}
            <div className="mt-6 flex flex-wrap items-baseline gap-3 rounded-xl border border-border/50 bg-card/60 p-4">
              <span className="font-display text-3xl font-extrabold tracking-tight text-foreground">
                {formatCurrency(price)}
              </span>
              {mrp != null && (
                <span className="text-base text-muted-foreground line-through decoration-muted-foreground/60">
                  {formatCurrency(mrp)}
                </span>
              )}
              {percent != null && mrp != null && (
                <PremiumBadge variant="destructive" size="sm" className="font-bold">
                  {percent}% OFF
                </PremiumBadge>
              )}
              <div className="w-full text-xs text-muted-foreground">
                Estimated tax and standard delivery charge calculated at checkout.
              </div>
            </div>

            {/* Stock status & SKU */}
            <div className="mt-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {stock > 0 ? (
                  stock <= 5 ? (
                    <PremiumBadge variant="warning" size="sm">
                      Only {stock} left in stock — order soon
                    </PremiumBadge>
                  ) : (
                    <PremiumBadge variant="success" size="sm">
                      In Stock · {stock} available
                    </PremiumBadge>
                  )
                ) : (
                  <PremiumBadge variant="destructive" size="sm">
                    Out of Stock
                  </PremiumBadge>
                )}
              </div>
              {displaySku && (
                <span className="font-mono text-muted-foreground/80">SKU: {displaySku}</span>
              )}
            </div>

            {/* Variant options selection */}
            {activeVariants.length > 0 && (
              <div className="mt-6 rounded-xl border border-border/60 bg-card p-4">
                {hasAttributes ? (
                  /* Multi-attribute selection (e.g., Size, Color) */
                  <div className="space-y-4">
                    {attributeKeys.map((key) => {
                      const values = attributeMap.get(key) ?? [];
                      const selectedVal = selectedAttributeValues[key];
                      return (
                        <div key={key}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              {key}{" "}
                              {requiresVariantSelection && (
                                <span className="text-destructive">*</span>
                              )}
                            </span>
                            {selectedVal && (
                              <span className="text-xs font-medium text-primary">
                                Selected: {selectedVal}
                              </span>
                            )}
                          </div>
                          <div
                            className="mt-2.5 flex flex-wrap gap-2"
                            role="radiogroup"
                            aria-label={key}
                          >
                            {values.map((val) => {
                              const isSelected = selectedVal === val;
                              const hasInStockOption = activeVariants.some((v) => {
                                const attrs = parseVariantAttributes(v.attributes);
                                return attrs[key] === val && v.stock > 0;
                              });
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  role="radio"
                                  aria-checked={isSelected}
                                  disabled={!hasInStockOption}
                                  onClick={() => {
                                    setSelectedAttributeValues((prev) => ({ ...prev, [key]: val }));
                                    setVariantAttempted(false);
                                  }}
                                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-accent ${
                                    isSelected
                                      ? "border-accent bg-accent/15 text-accent-foreground font-semibold shadow-xs"
                                      : !hasInStockOption
                                        ? "cursor-not-allowed border-border/30 bg-muted/30 text-muted-foreground/50 line-through"
                                        : "border-border/70 hover:border-accent/60 bg-background text-foreground"
                                  }`}
                                >
                                  {val}
                                  {!hasInStockOption && (
                                    <span className="ml-1 text-[10px]">(Out of stock)</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Flat variant selection */
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Available Options{" "}
                        {requiresVariantSelection && <span className="text-destructive">*</span>}
                      </span>
                      {selectedVariant && (
                        <span className="text-xs font-medium text-primary">
                          Selected: {selectedVariant.name}
                        </span>
                      )}
                    </div>

                    <div
                      className="mt-3 flex flex-wrap gap-2.5"
                      role="radiogroup"
                      aria-label="Product variants"
                    >
                      {activeVariants.map((v) => {
                        const isSelected = v.id === directVariantId;
                        const isOutOfStock = v.stock <= 0;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={isOutOfStock}
                            onClick={() => {
                              setDirectVariantId(v.id);
                              setVariantAttempted(false);
                              if (qty > v.stock) setQty(Math.max(1, v.stock));
                            }}
                            className={`group relative rounded-lg border px-3.5 py-2 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-accent ${
                              isSelected
                                ? "border-accent bg-accent/15 text-accent-foreground font-semibold shadow-xs"
                                : isOutOfStock
                                  ? "cursor-not-allowed border-border/30 bg-muted/30 text-muted-foreground/50 line-through"
                                  : "border-border/70 hover:border-accent/60 bg-background text-foreground"
                            }`}
                          >
                            <span>{v.name}</span>
                            {v.price_override != null && v.price_override !== p.price && (
                              <span className="ml-1.5 opacity-80">
                                ({formatCurrency(v.price_override)})
                              </span>
                            )}
                            {isOutOfStock && <span className="ml-1.5 text-[10px]">(Sold out)</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {variantAttempted && requiresVariantSelection && (
                  <div
                    className="mt-3 flex items-center gap-1.5 text-xs font-medium text-destructive"
                    role="alert"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Please select an option before adding to cart</span>
                  </div>
                )}
              </div>
            )}

            {/* Short / Main description */}
            <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {p.short_description || p.description}
            </p>

            {/* Quantity selector & CTA buttons */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div
                className="flex items-center rounded-lg border border-input bg-card shadow-2xs"
                role="group"
                aria-label="Quantity"
              >
                <button
                  type="button"
                  onClick={() => handleQuantityChange(qty - 1)}
                  className="px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40 transition-colors focus:outline-none focus:ring-1 focus:ring-accent"
                  disabled={qty <= 1 || addToCart.isPending || buyNow.isPending}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, stock)}
                  value={qty}
                  onChange={(e) => handleQuantityChange(parseInt(e.target.value, 10))}
                  aria-label="Selected quantity"
                  className="w-12 text-center text-sm font-semibold text-foreground bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => handleQuantityChange(qty + 1)}
                  className="px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40 transition-colors focus:outline-none focus:ring-1 focus:ring-accent"
                  disabled={!canBuy || qty >= stock || addToCart.isPending || buyNow.isPending}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>

              <AddToCartButton
                onClick={handleAdd}
                disabled={!canBuy || addToCart.isPending}
                isPending={addToCart.isPending}
                className="flex-1"
              />

              <Button
                size="lg"
                className="flex-1 gap-2 font-semibold shadow-xs"
                onClick={handleBuyNow}
                disabled={!canBuy || buyNow.isPending}
              >
                <Zap className="h-4 w-4" />
                {buyNow.isPending ? "Starting…" : "Buy now"}
              </Button>
            </div>

            {/* Truthful Trust & Delivery Disclosures */}
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-border/60 pt-6">
              <div className="flex items-start gap-2.5 rounded-lg border border-border/40 bg-card/40 p-3">
                <Truck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">Standard Delivery</p>
                  <p className="text-muted-foreground mt-0.5 leading-snug">
                    Calculated at checkout with order dispatch updates
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-border/40 bg-card/40 p-3">
                <RefreshCw className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">7-Day Returns</p>
                  <p className="text-muted-foreground mt-0.5 leading-snug">
                    Eligible items can be returned within 7 days of delivery
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-border/40 bg-card/40 p-3">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">Buyer Protection</p>
                  <p className="text-muted-foreground mt-0.5 leading-snug">
                    Secure checkout and customer support assistance
                  </p>
                </div>
              </div>
            </div>

            {/* Seller Information */}
            <div className="mt-6 flex items-center justify-between rounded-xl border border-border/60 bg-muted/20 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Sold and fulfilled by</p>
                  <p className="text-sm font-semibold text-foreground">
                    {p.seller_name || "Independent Marketplace Seller"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Product Full Description (if different from short) */}
        {p.short_description && p.description && p.description !== p.short_description && (
          <section className="mt-14 border-t border-border/60 pt-10">
            <PremiumSectionHeader title="Product Overview" />
            <div className="mt-4 prose prose-sm max-w-none text-muted-foreground leading-relaxed whitespace-pre-line">
              {p.description}
            </div>
          </section>
        )}

        {/* Integrated Product Details & Specifications Tabs */}
        <section className="mt-12 border-t border-border/60 pt-8" aria-label="Product details">
          <div className="mx-auto max-w-5xl rounded-2xl border border-border/60 bg-card shadow-xs overflow-hidden">
            {/* Scrollable mobile-safe tab bar */}
            <div
              role="tablist"
              aria-label="Product detail sections"
              className="flex items-center gap-1 overflow-x-auto border-b border-border/60 bg-muted/30 px-3 py-2 sm:px-4"
            >
              {(
                [
                  { id: "specifications", label: "Specifications" },
                  { id: "description", label: "Description" },
                  { id: "warranty", label: "Warranty" },
                  { id: "manufacturer", label: "Manufacturer Info" },
                  { id: "additional", label: "Additional Details" },
                ] as const
              ).map((tab) => {
                const active = detailTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDetailTab(tab.id)}
                    className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                      active
                        ? "bg-background text-primary shadow-2xs ring-1 ring-border/70"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-4 sm:p-6">
              {detailTab === "specifications" && (
                <div>
                  {specGroups.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {visibleSpecGroups.map((group) => (
                        <div
                          key={group.name}
                          className="overflow-hidden rounded-xl border border-border/60 bg-background"
                        >
                          <h3 className="border-b border-border/60 bg-muted/40 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-foreground">
                            {group.name}
                          </h3>
                          <table className="w-full divide-y divide-border/50 text-xs sm:text-sm">
                            <tbody>
                              {group.entries.map(([key, value], index) => (
                                <tr
                                  key={`${key}-${index}`}
                                  className="divide-x divide-border/50 hover:bg-muted/15 transition-colors"
                                >
                                  <th
                                    scope="row"
                                    className="w-[42%] bg-muted/20 px-3.5 py-2.5 text-left font-medium text-muted-foreground align-top"
                                  >
                                    {key}
                                  </th>
                                  <td className="px-3.5 py-2.5 text-foreground break-words align-top">
                                    {value}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Detailed specifications have not been provided by the seller for this listing.
                    </p>
                  )}
                  {totalSpecRows > 6 && (
                    <div className="mt-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAllSpecs((prev) => !prev)}
                      >
                        {showAllSpecs
                          ? "Show less"
                          : `See more specifications (${totalSpecRows - 6} more)`}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {detailTab === "description" && (
                <div className="max-w-3xl space-y-3 text-sm leading-relaxed text-foreground">
                  <p className="whitespace-pre-line break-words">{p.description}</p>
                </div>
              )}

              {detailTab === "warranty" &&
                (() => {
                  const warrantyEntries = specGroups
                    .flatMap((g) => g.entries)
                    .filter(([k]) => /warranty|guarantee/i.test(k));
                  return warrantyEntries.length > 0 ? (
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                      {warrantyEntries.map(([k, v], i) => (
                        <div
                          key={`${k}-${i}`}
                          className="rounded-lg border border-border/60 bg-background p-3.5"
                        >
                          <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                          <dd className="mt-1 font-medium text-foreground">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Warranty details have not been provided by the seller for this listing. Refer
                      to ShopSphere&apos;s standard 7-day eligible return policy for order issues.
                    </p>
                  );
                })()}

              {detailTab === "manufacturer" &&
                (() => {
                  const mfgEntries = specGroups
                    .flatMap((g) => g.entries)
                    .filter(([k]) => /brand|manufacturer|origin|country|model|importer/i.test(k));
                  return (
                    <div className="space-y-3 text-sm">
                      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border border-border/60 bg-background p-3.5">
                          <dt className="text-xs font-medium text-muted-foreground">Brand</dt>
                          <dd className="mt-1 font-medium text-foreground">
                            {p.brand?.name || "Not provided"}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border/60 bg-background p-3.5">
                          <dt className="text-xs font-medium text-muted-foreground">Sold by</dt>
                          <dd className="mt-1 font-medium text-foreground">
                            {p.seller_name || "Marketplace Seller"}
                          </dd>
                        </div>
                        {mfgEntries.map(([k, v], i) => (
                          <div
                            key={`${k}-${i}`}
                            className="rounded-lg border border-border/60 bg-background p-3.5"
                          >
                            <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                            <dd className="mt-1 font-medium text-foreground">{v}</dd>
                          </div>
                        ))}
                      </dl>
                      {mfgEntries.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          Additional manufacturer information has not been supplied for this
                          product.
                        </p>
                      )}
                    </div>
                  );
                })()}

              {detailTab === "additional" && (
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                  <div className="rounded-lg border border-border/60 bg-background p-3.5">
                    <dt className="text-xs font-medium text-muted-foreground">Category</dt>
                    <dd className="mt-1 font-medium text-foreground">
                      {p.category?.name || "Not provided"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background p-3.5">
                    <dt className="text-xs font-medium text-muted-foreground">SKU / Model</dt>
                    <dd className="mt-1 font-mono text-xs font-medium text-foreground break-all">
                      {p.sku || "Not provided"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background p-3.5">
                    <dt className="text-xs font-medium text-muted-foreground">Availability</dt>
                    <dd className="mt-1 font-medium text-foreground">
                      {p.stock > 0 ? `In stock (${p.stock})` : "Out of stock"}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </section>

        {/* Customer Reviews & Moderated Feedback */}
        <section
          id="customer-reviews"
          className="mt-14 border-t border-border/60 pt-10 scroll-mt-20"
        >
          <PremiumSectionHeader
            title="Customer Reviews"
            subtitle={
              alreadyReviewed ? "You have already shared feedback for this product." : undefined
            }
          />
          {user && !alreadyReviewed && (
            <div className="mt-6 rounded-xl border border-border/60 bg-card p-5 sm:p-6 shadow-xs">
              <h3 className="text-sm font-semibold text-foreground">Write a Review</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Share your authentic feedback to assist other customers.
              </p>
              <div className="mt-3">
                <label
                  id="rating-label"
                  className="block text-xs font-semibold text-foreground mb-1.5"
                >
                  Your rating <span className="text-destructive">*</span>
                </label>
                <div
                  role="radiogroup"
                  aria-labelledby="rating-label"
                  className="flex flex-wrap items-center gap-1"
                >
                  {Array.from({ length: 5 }).map((_, i) => {
                    const starVal = i + 1;
                    const isFilled = reviewRating >= starVal;
                    return (
                      <button
                        key={i}
                        type="button"
                        role="radio"
                        aria-checked={reviewRating === starVal}
                        onClick={() => setReviewRating(starVal)}
                        aria-label={`${starVal} of 5 stars`}
                        className="p-1 hover:scale-110 transition-transform focus:outline-none focus:ring-1 focus:ring-accent rounded"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            isFilled
                              ? "fill-accent text-accent"
                              : "text-muted-foreground/30 hover:text-accent/60"
                          }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-2 text-xs font-medium text-foreground">
                    {reviewRating > 0 ? `${reviewRating} / 5 stars` : "Select a rating (required)"}
                  </span>
                </div>
              </div>
              <Textarea
                rows={3}
                className="mt-3.5"
                placeholder="How was the product quality, fit, and delivery? (optional)…"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                {reviewImages.map((image, index) => (
                  <div
                    key={image.preview}
                    className="group relative h-16 w-16 overflow-hidden rounded-lg border border-border/60 shadow-xs"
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
                    className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-[10px] text-muted-foreground hover:border-accent/60 transition-colors"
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
                Optional: attach up to 5 JPEG, PNG or WebP images (max 5 MB each).
              </p>

              <Button
                size="sm"
                className="mt-4"
                disabled={submitReview.isPending || reviewRating === 0}
                onClick={() => submitReview.mutate()}
              >
                {submitReview.isPending ? "Submitting…" : "Submit Review"}
              </Button>
            </div>
          )}

          <div className="mt-6 space-y-4">
            {reviews.isLoading && <Skeleton className="h-24 w-full rounded-xl" />}
            {reviews.data?.length === 0 && (
              <div className="rounded-xl border border-dashed border-border/80 p-8 text-center">
                <p className="text-sm font-medium text-foreground">No customer reviews yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Purchased this product? Share your experience to help the community.
                </p>
              </div>
            )}
            {reviews.data?.map((r) => (
              <div key={r.id} className="rounded-xl border border-border/60 bg-card p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <span>{r.user_name}</span>
                    {r.is_verified && (
                      <span className="inline-flex items-center gap-1 text-xs text-secondary font-medium">
                        <BadgeCheck className="h-3.5 w-3.5" /> Verified Purchase
                      </span>
                    )}
                    {r.moderation_status && r.moderation_status !== "approved" && (
                      <PremiumBadge variant="outline" size="sm" className="capitalize">
                        {r.moderation_status}
                      </PremiumBadge>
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
                  <p className="mt-2.5 whitespace-pre-line text-sm text-muted-foreground leading-relaxed">
                    {r.comment}
                  </p>
                )}
                {r.images && r.images.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.images.map((image) => {
                      const src = resolveImageUrl(image.url);
                      return src ? (
                        <PremiumProductImage
                          key={image.id}
                          src={src}
                          alt="Review image"
                          aspect="square"
                          loading="lazy"
                          className="h-20 w-20 rounded-md overflow-hidden border border-border/40"
                        />
                      ) : null;
                    })}
                  </div>
                )}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-3 text-xs text-muted-foreground">
                  <div>{formatDate(r.created_at)}</div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={!user || voteHelpful.isPending}
                      onClick={() => voteHelpful.mutate(r.id)}
                      className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors disabled:opacity-50"
                      title={user ? "Mark as helpful" : "Sign in to vote"}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>Helpful ({r.helpful_count ?? 0})</span>
                    </button>
                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportModalReviewId(r.id);
                          setReportReason("spam");
                          setReportDetails("");
                        }}
                        className="inline-flex items-center gap-1.5 hover:text-destructive transition-colors"
                        title="Report review"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>Report</span>
                      </button>
                    )}
                    {(user?.id === p.seller_id || user?.role === "admin") &&
                      !r.seller_response &&
                      replyingReviewId !== r.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingReviewId(r.id);
                            setSellerReplyText("");
                          }}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Reply as {user?.role === "admin" ? "Admin" : "Seller"}</span>
                        </button>
                      )}
                  </div>
                </div>

                {/* Seller Reply Box */}
                {r.seller_response && (
                  <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-primary">
                      <CornerDownRight className="h-3.5 w-3.5" />
                      <span>Response from Seller</span>
                      {r.seller_response_at && (
                        <span className="text-[10px] font-normal text-muted-foreground">
                          • {formatDate(r.seller_response_at)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-foreground/90 leading-relaxed">
                      {r.seller_response}
                    </p>
                  </div>
                )}

                {/* Seller reply form */}
                {replyingReviewId === r.id && (
                  <div className="mt-3 rounded-lg border border-border/80 bg-muted/40 p-3">
                    <p className="text-xs font-semibold text-foreground">
                      Post response to this review
                    </p>
                    <Textarea
                      rows={2}
                      className="mt-2 text-xs"
                      placeholder="Write your official response..."
                      value={sellerReplyText}
                      onChange={(e) => setSellerReplyText(e.target.value)}
                    />
                    <div className="mt-2 flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setReplyingReviewId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!sellerReplyText.trim() || submitSellerReply.isPending}
                        onClick={() =>
                          submitSellerReply.mutate({
                            reviewId: r.id,
                            response: sellerReplyText.trim(),
                          })
                        }
                      >
                        {submitSellerReply.isPending ? "Posting…" : "Post response"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Q&A Section */}
          <div className="mt-12 border-t border-border/60 pt-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold tracking-tight text-foreground">
                  Questions & Answers
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Have questions about this item? Ask our community or seller.
                </p>
              </div>
            </div>

            {user ? (
              <div className="mt-4 rounded-xl border border-border/60 bg-card p-4 shadow-xs">
                <p className="text-xs font-semibold text-foreground">Ask a question</p>
                <div className="mt-2 flex gap-2">
                  <Input
                    placeholder="e.g. Does this support fast charging? What are the exact dimensions?"
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    className="text-sm"
                  />
                  <Button
                    size="sm"
                    disabled={newQuestionText.trim().length < 5 || askQuestion.isPending}
                    onClick={() => askQuestion.mutate(newQuestionText.trim())}
                  >
                    <Send className="mr-1 h-3.5 w-3.5" />
                    {askQuestion.isPending ? "Asking…" : "Ask"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
                <Link
                  to="/login"
                  search={{ redirect: `/products/${id}` }}
                  className="font-semibold text-primary underline"
                >
                  Sign in
                </Link>{" "}
                to ask questions regarding specifications or compatibility.
              </div>
            )}

            <div className="mt-6 space-y-4">
              {questions.isLoading && <Skeleton className="h-20 w-full rounded-xl" />}
              {questions.data?.length === 0 && (
                <p className="text-xs text-muted-foreground italic">
                  No questions asked yet. Be the first to ask!
                </p>
              )}
              {questions.data?.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-border/60 bg-card p-4 text-sm shadow-xs"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="font-bold text-accent">Q:</span>
                    <div className="flex-1">
                      <p className="font-semibold text-foreground">{q.question}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Asked by {q.user_name} on {formatDate(q.created_at)}
                      </p>

                      {/* Answers */}
                      {q.answers && q.answers.length > 0 ? (
                        <div className="mt-3 space-y-2.5 border-l-2 border-primary/30 pl-3">
                          {q.answers.map((a) => (
                            <div key={a.id} className="text-xs">
                              <p className="text-foreground leading-relaxed">{a.answer}</p>
                              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                <span className="font-semibold text-primary capitalize">
                                  {a.user_role === "seller"
                                    ? "Seller Response"
                                    : a.user_role === "admin"
                                      ? "Admin Staff"
                                      : a.user_name}
                                </span>
                                <span>• {formatDate(a.created_at)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs italic text-muted-foreground">
                          Awaiting answer from seller or community.
                        </p>
                      )}

                      {/* Answer button for seller/admin */}
                      {(user?.id === p.seller_id || user?.role === "admin") &&
                        answeringQuestionId !== q.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setAnsweringQuestionId(q.id);
                              setAnswerText("");
                            }}
                            className="mt-2 text-xs font-medium text-primary hover:underline"
                          >
                            Answer this question
                          </button>
                        )}

                      {/* Answer input */}
                      {answeringQuestionId === q.id && (
                        <div className="mt-3 rounded-lg border border-border/80 bg-muted/30 p-2.5">
                          <Textarea
                            rows={2}
                            placeholder="Write your verified answer..."
                            value={answerText}
                            onChange={(e) => setAnswerText(e.target.value)}
                            className="text-xs"
                          />
                          <div className="mt-2 flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setAnsweringQuestionId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={!answerText.trim() || answerQuestion.isPending}
                              onClick={() =>
                                answerQuestion.mutate({
                                  questionId: q.id,
                                  answer: answerText.trim(),
                                })
                              }
                            >
                              {answerQuestion.isPending ? "Posting…" : "Submit answer"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Report Review Dialog */}
        <Dialog
          open={!!reportModalReviewId}
          onOpenChange={(open) => !open && setReportModalReviewId(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Report Review</DialogTitle>
              <DialogDescription>
                Help us understand why this review violates marketplace policies.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Reason</label>
                <Select
                  value={reportReason}
                  onValueChange={(val) => setReportReason(val as typeof reportReason)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select reason" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="spam">Spam or advertising</SelectItem>
                    <SelectItem value="inappropriate">Inappropriate / offensive content</SelectItem>
                    <SelectItem value="fake">Fake review / conflict of interest</SelectItem>
                    <SelectItem value="irrelevant">Irrelevant to product</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Additional details (optional)</label>
                <Textarea
                  rows={3}
                  placeholder="Provide any additional context..."
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setReportModalReviewId(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={reportReview.isPending}
                onClick={() => {
                  if (reportModalReviewId) {
                    reportReview.mutate({
                      reviewId: reportModalReviewId,
                      reason: reportReason,
                      details: reportDetails.trim() || undefined,
                    });
                  }
                }}
              >
                {reportReview.isPending ? "Submitting…" : "Submit report"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Similar Products Shelf */}
        {related.data && related.data.length > 0 && (
          <section className="mt-16 border-t border-border/60 pt-10">
            <PremiumSectionHeader
              title="Similar Products"
              subtitle="Picks from the same category and parent department"
            />
            <div className="mt-6">
              <ProductGrid products={related.data.slice(0, 4)} loading={related.isLoading} />
            </div>
          </section>
        )}

        {/* More Products Discovery Shelf */}
        {moreDiscoveryItems.length > 0 && (
          <section className="mt-14 border-t border-border/60 pt-10">
            <PremiumSectionHeader
              title="More Products to Explore"
              subtitle="Recently listed image-ready items across the marketplace"
            />
            <div className="mt-6">
              <ProductGrid products={moreDiscoveryItems} loading={moreProducts.isLoading} />
            </div>
          </section>
        )}

        {/* Recently Viewed Products Shelf */}
        {recentlyViewedQuery.data && recentlyViewedQuery.data.length > 0 && (
          <section className="mt-14 border-t border-border/60 pt-10">
            <PremiumSectionHeader title="Recently Viewed" subtitle="Pick up where you left off" />
            <div className="mt-6">
              <ProductGrid products={recentlyViewedQuery.data.slice(0, 4)} />
            </div>
          </section>
        )}

        {/* Lightbox / Zoom Dialog */}
        <Dialog open={lightbox} onOpenChange={setLightbox}>
          <DialogContent className="max-w-4xl border-0 bg-transparent p-0 shadow-none">
            <DialogTitle className="sr-only">{p.name}</DialogTitle>
            <div className="relative">
              {currentImage && (
                <PremiumProductImage
                  src={currentImage}
                  alt={p.name}
                  aspect="landscape"
                  loading="eager"
                  priority
                  className="max-h-[85vh] w-full object-contain"
                />
              )}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex - 1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow-sm text-foreground hover:bg-background"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => showImage(safeImageIndex + 1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow-sm text-foreground hover:bg-background"
                    aria-label="Next image"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Mobile Sticky Purchase Bar */}
      <div
        className="fixed bottom-0 left-0 right-0 z-40 block md:hidden border-t border-border/80 bg-background/95 backdrop-blur-md px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-lg"
        role="region"
        aria-label="Quick purchase bar"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-display text-base font-bold text-foreground whitespace-nowrap">
                {formatCurrency(price)}
              </span>
              {mrp != null && (
                <span className="text-[11px] text-muted-foreground line-through truncate">
                  {formatCurrency(mrp)}
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">
              {stock > 0 ? (
                requiresVariantSelection ? (
                  <span className="text-amber-600 font-medium">Select option</span>
                ) : (
                  <span className="text-emerald-600 font-medium">In stock ({stock})</span>
                )
              ) : (
                <span className="text-destructive font-medium">Out of stock</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="outline"
              disabled={!canBuy || addToCart.isPending}
              onClick={handleAdd}
              className="text-xs font-semibold px-2.5 h-9"
            >
              Add to Cart
            </Button>
            <Button
              size="sm"
              disabled={!canBuy || buyNow.isPending}
              onClick={handleBuyNow}
              className="text-xs font-semibold px-3 h-9 gap-1"
            >
              <Zap className="h-3.5 w-3.5" />
              Buy Now
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function PackageIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 10V4a1 1 0 0 0-1-1h-9l-4 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1z" />
      <path d="M22 4l-4.59 4.59a1 1 0 0 1-1.41 0L13 5.41 9.59 9h-1.18l-4.59 4.59A1 1 0 0 1 2 15v-6a1 1 0 0 1 1-1h8l4-4z" />
    </svg>
  );
}
