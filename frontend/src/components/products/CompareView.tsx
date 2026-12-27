import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  GitCompareArrows,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AccountShell } from "@/components/account/AccountShell";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PremiumBadge, PremiumProductImage } from "@/components/ui/premium";
import { useAuth } from "@/lib/auth/AuthContext";
import { useCompare } from "@/lib/compare/useCompare";
import { categoriesApi } from "@/lib/api/categories";
import { productsApi } from "@/lib/api/products";
import { discountPercent, formatCurrency } from "@/lib/format";
import { resolveImageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/types";

function parseSpecifications(raw?: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v !== null && v !== undefined && String(v).trim() !== "") {
          out[k] = String(v).trim();
        }
      }
      return out;
    }
  } catch {
    // ignore malformed specs
  }
  return {};
}

type SpecGroupName =
  | "Processor & Memory"
  | "Display & Audio"
  | "Connectivity & Compatibility"
  | "Material & Construction"
  | "Dimensions & Weight"
  | "Warranty"
  | "General Specifications";

function classifySpecKey(key: string): SpecGroupName {
  const k = key.toLowerCase();
  if (/cpu|processor|chip|ram|memory|storage|ssd|hdd|rom|gpu|graphics/.test(k)) {
    return "Processor & Memory";
  }
  if (/display|screen|resolution|refresh|panel|audio|speaker|mic|sound/.test(k)) {
    return "Display & Audio";
  }
  if (/wifi|wi-fi|bluetooth|usb|hdmi|port|connect|compat|network|5g|lte|nfc|jack/.test(k)) {
    return "Connectivity & Compatibility";
  }
  if (/material|fabric|cotton|leather|finish|build|frame|sole|fit|collar|sleeve/.test(k)) {
    return "Material & Construction";
  }
  if (/weight|dimension|size|height|width|depth|length|capacity|volume/.test(k)) {
    return "Dimensions & Weight";
  }
  if (/warranty|guarantee/.test(k)) {
    return "Warranty";
  }
  return "General Specifications";
}

function getVariantSummary(p: Product): string {
  const active = (p.variants ?? []).filter((v) => v.is_active !== false);
  if (active.length === 0) return "Not provided";
  const names = active.map((v) => v.name).filter(Boolean);
  return names.length > 0
    ? names.slice(0, 6).join(", ") + (names.length > 6 ? "…" : "")
    : `${active.length} variants`;
}

function ProductSelectDialog({
  open,
  onOpenChange,
  slotLabel,
  selectedIds,
  currentSlotId,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  slotLabel: string;
  selectedIds: string[];
  currentSlotId?: string;
  onSelect: (product: Product) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  useEffect(() => {
    if (open) {
      setSearch("");
      setCategory("all");
    }
  }, [open]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
    enabled: open,
  });

  const productsQuery = useQuery({
    queryKey: ["compare-picker", search, category],
    queryFn: () =>
      productsApi.list({
        q: search.trim() || undefined,
        category: category === "all" ? undefined : category,
        limit: 24,
      }),
    enabled: open,
  });

  const items = productsQuery.data?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-primary" />
            <span>{slotLabel}</span>
          </DialogTitle>
          <DialogDescription>
            Search and filter active catalog products to compare side by side.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, brand, or SKU…"
              className="pl-9"
              aria-label="Search products to compare"
            />
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Filter by category">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {(categoriesQuery.data ?? []).map((cat) => (
                <SelectItem key={cat.id} value={cat.slug || cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-2 flex-1 overflow-y-auto pr-1">
          {productsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : productsQuery.isError ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-xs text-destructive">
              Could not load catalog products. Please try again.
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No matching active products found. Try clearing your search or category filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {items.map((p) => {
                const img = resolveImageUrl(p.image_url || p.images?.[0]?.url);
                const alreadyInOtherSlot = selectedIds.includes(p.id) && p.id !== currentSlotId;
                const isCurrent = p.id === currentSlotId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={alreadyInOtherSlot}
                    onClick={() => {
                      onSelect(p);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                      alreadyInOtherSlot
                        ? "cursor-not-allowed border-border/50 bg-muted/40 opacity-60"
                        : isCurrent
                          ? "border-primary bg-primary/5"
                          : "border-border/70 bg-card hover:border-primary/60 hover:bg-muted/30",
                    )}
                  >
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {img ? (
                        <img src={img} alt={p.name} className="h-full w-full object-contain p-1" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground/60">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-semibold text-foreground">
                        {p.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(p.price)}
                        </span>
                        {p.seller_name && <span>· {p.seller_name}</span>}
                      </div>
                      {alreadyInOtherSlot && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-primary">
                          <Check className="h-3 w-3" /> Already selected
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface ComparisonRow {
  label: string;
  values: string[];
  highlightDiff?: boolean;
}

export function CompareView() {
  const { user } = useAuth();
  const { ids, setAt, add, remove, clear, maxItems } = useCompare();

  const [pickerState, setPickerState] = useState<{
    open: boolean;
    slotIndex: number;
    label: string;
    currentId?: string;
  }>({ open: false, slotIndex: 0, label: "Select first product" });

  const productQueries = useQueries({
    queries: ids.map((id) => ({
      queryKey: ["product", id],
      queryFn: () => productsApi.get(id),
      retry: false,
    })),
  });

  const isLoading = productQueries.some((q) => q.isLoading);
  const loadedEntries = productQueries.map((q, idx) => ({
    index: idx,
    id: ids[idx],
    data: q.data,
    isError: q.isError,
  }));

  const validProducts: Product[] = loadedEntries
    .map((e) => e.data)
    .filter((p): p is Product => !!p);

  const specMaps = useMemo(
    () => validProducts.map((p) => parseSpecifications(p.specifications)),
    [validProducts],
  );

  // Build grouped comparison sections dynamically from real data
  const groupedSections = useMemo(() => {
    if (validProducts.length < 2) return [];

    const overviewRows: ComparisonRow[] = [
      {
        label: "Brand",
        values: validProducts.map((p) => p.brand?.name || "Not provided"),
      },
      {
        label: "SKU / Model",
        values: validProducts.map((p) => p.sku || "Not provided"),
      },
      {
        label: "Selling Price",
        values: validProducts.map((p) => formatCurrency(p.price)),
      },
      {
        label: "MRP",
        values: validProducts.map((p) =>
          p.mrp != null && Number(p.mrp) > Number(p.price) ? formatCurrency(p.mrp) : "Not provided",
        ),
      },
      {
        label: "Discount",
        values: validProducts.map((p) => {
          const pct = p.discount_percentage ?? discountPercent(p.price, p.mrp);
          return pct != null && pct > 0 ? `${Math.round(pct)}% off` : "Not provided";
        }),
      },
      {
        label: "Category",
        values: validProducts.map((p) => p.category?.name || "Not provided"),
      },
      {
        label: "Variants / Options",
        values: validProducts.map(getVariantSummary),
      },
      {
        label: "Stock & Availability",
        values: validProducts.map((p) =>
          (p.stock ?? 0) > 0 ? `In stock (${p.stock} available)` : "Out of stock",
        ),
      },
      {
        label: "Seller",
        values: validProducts.map((p) => p.seller_name || "Not provided"),
      },
      {
        label: "Delivery & Returns",
        values: validProducts.map(
          () => "Standard/Express/Priority options at checkout · 7-day eligible return window",
        ),
      },
    ];

    // Category-aware dynamic specification groups (only include groups that have real keys)
    const groupOrder: SpecGroupName[] = [
      "General Specifications",
      "Processor & Memory",
      "Display & Audio",
      "Connectivity & Compatibility",
      "Material & Construction",
      "Dimensions & Weight",
      "Warranty",
    ];
    const allSpecKeys = Array.from(new Set(specMaps.flatMap((m) => Object.keys(m))));
    const specGroups = groupOrder
      .map((group) => {
        const keys = allSpecKeys.filter((k) => classifySpecKey(k) === group);
        if (keys.length === 0) return null;
        return {
          title: group,
          rows: keys.map((key) => ({
            label: key,
            values: specMaps.map((m) => m[key] || "Not provided"),
          })),
        };
      })
      .filter((g): g is { title: SpecGroupName; rows: ComparisonRow[] } => g !== null);

    return [{ title: "Overview, Pricing & Availability", rows: overviewRows }, ...specGroups];
  }, [validProducts, specMaps]);

  const openSlotPicker = (slotIndex: number, currentId?: string) => {
    const labels = [
      "Select first product",
      "Select second product",
      "Select third product",
      "Select fourth product",
    ];
    setPickerState({
      open: true,
      slotIndex,
      label: currentId
        ? `Replace position ${slotIndex + 1}`
        : labels[slotIndex] || "Select product",
      currentId,
    });
  };

  const handleSelectProduct = (product: Product) => {
    const slotIndex = pickerState.slotIndex;
    const res = slotIndex < ids.length ? setAt(slotIndex, product.id) : add(product.id);
    if ("added" in res && !res.added) {
      toast.error(res.reason || "Could not add product");
      return;
    }
    if ("updated" in res && !res.updated) {
      toast.error(res.reason || "Could not update comparison");
      return;
    }
    toast.success(`Selected ${product.name}`);
  };

  // Always show at least 2 slots; show an extra slot up to maxItems=4 when filled
  const slotCount = Math.min(maxItems, Math.max(2, ids.length + (ids.length < maxItems ? 1 : 0)));
  const slots = Array.from({ length: slotCount }, (_, i) => i);

  const hasDiff = (values: string[]) => new Set(values.map((v) => v.toLowerCase())).size > 1;

  const content = (
    <div className="min-w-0 overflow-x-clip rounded-xl border border-border/60 bg-card p-4 shadow-xs sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground sm:text-2xl">
            <GitCompareArrows className="h-5 w-5 shrink-0 text-primary" />
            <span>Product Comparison</span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Comparing {ids.length} of {maxItems} products using live catalog specifications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ids.length < maxItems && (
            <Button
              type="button"
              size="sm"
              onClick={() => openSlotPicker(ids.length)}
              className="min-h-[40px] gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add product</span>
            </Button>
          )}
          <Link to="/products">
            <Button variant="outline" size="sm" className="min-h-[40px] gap-1.5 text-xs">
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Browse catalog</span>
            </Button>
          </Link>
          {ids.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clear}
              className="min-h-[40px] gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear comparison</span>
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Product Selection Slots */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {slots.map((slotIndex) => {
          const id = ids[slotIndex];
          const entry = loadedEntries[slotIndex];
          const product = entry?.data;

          if (!id) {
            const label =
              slotIndex === 0
                ? "Position 1 — Select first product"
                : slotIndex === 1
                  ? "Position 2 — Select second product"
                  : `Position ${slotIndex + 1} — Add product`;
            return (
              <div
                key={`empty-${slotIndex}`}
                className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-border/80 bg-muted/20 p-5 text-center"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Plus className="h-5 w-5" />
                </div>
                <p className="mt-3 text-xs font-semibold text-foreground">{label}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Choose any active product from the catalog.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openSlotPicker(slotIndex)}
                  className="mt-4 min-h-[38px] text-xs"
                >
                  Select Product
                </Button>
              </div>
            );
          }

          if (!product && entry?.isError) {
            return (
              <div
                key={`err-${slotIndex}`}
                className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/5 p-5 text-center"
              >
                <AlertCircle className="h-6 w-6 text-amber-600" />
                <p className="mt-2 text-xs font-medium text-foreground">Product unavailable</p>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openSlotPicker(slotIndex, id)}
                  >
                    Replace
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => remove(id)}>
                    Remove
                  </Button>
                </div>
              </div>
            );
          }

          if (!product) {
            return <Skeleton key={`load-${slotIndex}`} className="h-[210px] w-full rounded-xl" />;
          }

          const img = resolveImageUrl(product.image_url || product.images?.[0]?.url);
          return (
            <div
              key={product.id}
              className="flex min-w-0 flex-col rounded-xl border border-border/70 bg-background p-4 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Position {slotIndex + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${product.name} from comparison`}
                  onClick={() => remove(product.id)}
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <Link
                to="/products/$id"
                params={{ id: product.id }}
                className="mt-2 flex flex-1 flex-col"
              >
                <div className="aspect-square w-full max-w-[120px] self-center overflow-hidden rounded-lg bg-muted">
                  <PremiumProductImage
                    src={img}
                    alt={product.name}
                    aspect="square"
                    className="h-full w-full"
                  />
                </div>
                <div className="mt-3 line-clamp-2 text-xs font-semibold text-foreground hover:text-primary">
                  {product.name}
                </div>
                <div className="mt-1 text-sm font-bold text-foreground tabular-nums">
                  {formatCurrency(product.price)}
                </div>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openSlotPicker(slotIndex, product.id)}
                className="mt-3 h-8 w-full gap-1.5 text-xs"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Replace</span>
              </Button>
            </div>
          );
        })}
      </div>

      {/* Automatic Side-by-Side Comparison Matrix when >= 2 products selected */}
      {isLoading && validProducts.length < 2 ? (
        <div className="mt-8 space-y-3">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : validProducts.length < 2 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-muted/15 p-6 text-center text-xs text-muted-foreground">
          Select at least <strong>two products</strong> above to automatically generate the
          side-by-side comparison matrix.
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-foreground">
              Side-by-Side Comparison Matrix
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              Shaded rows indicate differences between selected products
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border/70 bg-muted/40">
                  <th className="w-44 p-3.5 font-semibold text-muted-foreground">Attribute</th>
                  {validProducts.map((p) => (
                    <th
                      key={`hdr-${p.id}`}
                      className="min-w-[180px] p-3.5 font-semibold text-foreground"
                    >
                      <span className="line-clamp-2">{p.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupedSections.map((section) => (
                  <SectionBlock
                    key={section.title}
                    title={section.title}
                    rows={section.rows}
                    colSpan={validProducts.length + 1}
                    hasDiff={hasDiff}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ProductSelectDialog
        open={pickerState.open}
        onOpenChange={(open) => setPickerState((prev) => ({ ...prev, open }))}
        slotLabel={pickerState.label}
        selectedIds={ids}
        currentSlotId={pickerState.currentId}
        onSelect={handleSelectProduct}
      />
    </div>
  );

  if (user) {
    return (
      <AccountShell
        title="Product Comparison"
        subtitle="Select up to four catalog products to compare specifications, pricing, and availability side by side."
      >
        {content}
      </AccountShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{content}</div>
    </AppShell>
  );
}

function SectionBlock({
  title,
  rows,
  colSpan,
  hasDiff,
}: {
  title: string;
  rows: ComparisonRow[];
  colSpan: number;
  hasDiff: (values: string[]) => boolean;
}) {
  return (
    <>
      <tr className="border-y border-border/70 bg-muted/60">
        <td
          colSpan={colSpan}
          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-foreground"
        >
          {title}
        </td>
      </tr>
      {rows.map((row) => {
        const differs = hasDiff(row.values);
        return (
          <tr
            key={`${title}-${row.label}`}
            className={cn(
              "border-b border-border/50 last:border-b-0",
              differs && "bg-primary/[0.04]",
            )}
          >
            <td className="p-3.5 align-top font-medium text-muted-foreground">
              <div className="flex flex-wrap items-center gap-1.5">
                <span>{row.label}</span>
                {differs && (
                  <PremiumBadge variant="secondary" size="sm" className="text-[9px] px-1.5 py-0">
                    Differs
                  </PremiumBadge>
                )}
              </div>
            </td>
            {row.values.map((val, idx) => (
              <td
                key={`${title}-${row.label}-${idx}`}
                className={cn(
                  "p-3.5 align-top break-words",
                  val === "Not provided" ? "text-muted-foreground/70 italic" : "text-foreground",
                  differs && val !== "Not provided" && "font-medium",
                )}
              >
                {val}
              </td>
            ))}
          </tr>
        );
      })}
    </>
  );
}
