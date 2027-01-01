import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { X, Filter, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProductGrid } from "@/components/products/ProductGrid";
import {
  PremiumSkeletonProduct,
  PremiumBadge,
  PremiumSectionHeader,
  PremiumEmptyState,
} from "@/components/ui/premium";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { productsApi } from "@/lib/api/products";
import { categoriesApi } from "@/lib/api/categories";
import { brandsApi } from "@/lib/api/brands";
import { buildDepartmentTree } from "@/components/layout/categoryIcons";

type Sort = "newest" | "price_asc" | "price_desc" | "rating" | "popularity" | "discount";

interface Search {
  q?: string;
  category?: string;
  brand_id?: string;
  min?: number;
  max?: number;
  min_rating?: number;
  in_stock?: boolean;
  has_discount?: boolean;
  sort?: Sort;
  page?: number;
}

const SORTS: Sort[] = ["newest", "price_asc", "price_desc", "rating", "popularity", "discount"];

export const Route = createFileRoute("/products")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s.q === "string" ? s.q : undefined,
    category: typeof s.category === "string" ? s.category : undefined,
    brand_id: typeof s.brand_id === "string" ? s.brand_id : undefined,
    min: s.min ? Number(s.min) : undefined,
    max: s.max ? Number(s.max) : undefined,
    min_rating: s.min_rating ? Number(s.min_rating) : undefined,
    in_stock: s.in_stock === "true" || s.in_stock === true ? true : undefined,
    has_discount: s.has_discount === "true" || s.has_discount === true ? true : undefined,
    sort: (SORTS as string[]).includes(s.sort as string) ? (s.sort as Sort) : undefined,
    page: s.page ? Number(s.page) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Shop all products — ShopSphere" },
      {
        name: "description",
        content: "Browse the full ShopSphere catalog with filters, search, and sorting.",
      },
    ],
  }),
  component: ProductsPage,
});

function ProductsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [minLocal, setMinLocal] = useState(search.min?.toString() ?? "");
  const [maxLocal, setMaxLocal] = useState(search.max?.toString() ?? "");
  const [searchInput, setSearchInput] = useState(search.q ?? "");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync search input state if query param changes externally (e.g., header search or back button)
  useEffect(() => {
    setSearchInput(search.q ?? "");
  }, [search.q]);

  // Debounced search input handler
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if ((search.q ?? "") !== trimmed) {
        navigate({
          search: (prev: Search) =>
            ({ ...prev, q: trimmed || undefined, page: undefined }) as never,
        });
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, search.q, navigate]);

  const categories = useQuery({ queryKey: ["categories"], queryFn: () => categoriesApi.list() });
  const { departments: parentDepartments, childrenByParent } = buildDepartmentTree(
    categories.data ?? [],
  );
  const selectedCategoryObj = categories.data?.find(
    (c) =>
      c.id === search.category ||
      (c.slug != null &&
        search.category != null &&
        c.slug.toLowerCase() === search.category.toLowerCase()),
  );
  const brands = useQuery({ queryKey: ["brands"], queryFn: () => brandsApi.list() });
  const products = useQuery({
    queryKey: ["products", search],
    queryFn: () => productsApi.list({ ...search, limit: 24 }),
  });

  const update = (patch: Partial<Search>) =>
    navigate({ search: (prev: Search) => ({ ...prev, ...patch, page: undefined }) as never });

  const toggleFlag = (key: "in_stock" | "has_discount") =>
    update({ [key]: search[key] ? undefined : true } as Partial<Search>);

  const activeFilters = [
    search.q && {
      label: `Search: "${search.q}"`,
      remove: () => {
        setSearchInput("");
        return update({ q: undefined });
      },
    },
    search.category && {
      label: `Category: ${selectedCategoryObj?.name ?? "Category"}`,
      remove: () => update({ category: undefined }),
    },
    search.brand_id && {
      label: `Brand: ${brands.data?.find((b) => b.id === search.brand_id)?.name ?? "Brand"}`,
      remove: () => update({ brand_id: undefined }),
    },
    search.min != null && {
      label: `Min price: ₹${search.min}`,
      remove: () => {
        setMinLocal("");
        return update({ min: undefined });
      },
    },
    search.max != null && {
      label: `Max price: ₹${search.max}`,
      remove: () => {
        setMaxLocal("");
        return update({ max: undefined });
      },
    },
    search.min_rating && {
      label: `${search.min_rating}+ Stars`,
      remove: () => update({ min_rating: undefined }),
    },
    search.in_stock && { label: "In stock only", remove: () => toggleFlag("in_stock") },
    search.has_discount && { label: "On sale", remove: () => toggleFlag("has_discount") },
  ].filter((f): f is { label: string; remove: () => Promise<void> } => Boolean(f));

  const sortLabels: Record<Sort, string> = {
    newest: "Newest arrivals",
    price_asc: "Price: Low to high",
    price_desc: "Price: High to low",
    rating: "Top rated",
    popularity: "Popularity",
    discount: "Biggest discount",
  };

  const currentSortLabel = sortLabels[search.sort ?? "newest"];
  const totalResults = products.data?.total ?? 0;

  const FilterPanel = () => (
    <div className="space-y-6">
      <div className="premium-field">
        <Label htmlFor="catalog-search" className="premium-field-label">
          Search catalog
        </Label>
        <Input
          id="catalog-search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Product name, SKU, keywords…"
          className="premium-field-input"
        />
      </div>

      <div className="premium-field">
        <Label className="premium-field-label">Category</Label>
        <Select
          value={selectedCategoryObj?.id ?? "all"}
          onValueChange={(v) => {
            if (v === "all") return update({ category: undefined });
            const chosen = categories.data?.find((c) => c.id === v);
            return update({ category: chosen?.slug || v });
          }}
        >
          <SelectTrigger className="premium-field-input mt-2">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {parentDepartments.map((dept) => {
              const kids = childrenByParent[dept.id] ?? [];
              return [
                <SelectItem key={dept.id} value={dept.id} className="font-semibold">
                  {dept.name}
                </SelectItem>,
                ...kids.map((child) => (
                  <SelectItem
                    key={child.id}
                    value={child.id}
                    className="pl-6 text-muted-foreground"
                  >
                    — {child.name}
                  </SelectItem>
                )),
              ];
            })}
          </SelectContent>
        </Select>
      </div>

      <div className="premium-field">
        <Label className="premium-field-label">Brand</Label>
        <Select
          value={search.brand_id ?? "all"}
          onValueChange={(v) => update({ brand_id: v === "all" ? undefined : v })}
        >
          <SelectTrigger className="premium-field-input mt-2">
            <SelectValue placeholder="All brands" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All brands</SelectItem>
            {brands.data
              ?.filter((b) => b.is_active)
              .map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      <div className="premium-field">
        <Label className="premium-field-label">Price range (₹)</Label>
        <div className="mt-2 flex items-center gap-2">
          <Input
            type="number"
            placeholder="Min"
            value={minLocal}
            onChange={(e) => setMinLocal(e.target.value)}
            className="premium-field-input flex-1"
          />
          <span className="text-muted-foreground">-</span>
          <Input
            type="number"
            placeholder="Max"
            value={maxLocal}
            onChange={(e) => setMaxLocal(e.target.value)}
            className="premium-field-input flex-1"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-2 w-full"
          onClick={() =>
            update({
              min: minLocal ? Number(minLocal) : undefined,
              max: maxLocal ? Number(maxLocal) : undefined,
            })
          }
        >
          Apply price
        </Button>
      </div>

      <div className="premium-field">
        <Label className="premium-field-label">Customer rating</Label>
        <Select
          value={search.min_rating?.toString() ?? "all"}
          onValueChange={(v) => update({ min_rating: v === "all" ? undefined : Number(v) })}
        >
          <SelectTrigger className="premium-field-input mt-2">
            <SelectValue placeholder="Any rating" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any rating</SelectItem>
            <SelectItem value="4">4★ & above</SelectItem>
            <SelectItem value="3">3★ & above</SelectItem>
            <SelectItem value="2">2★ & above</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3 pt-2 border-t border-border/50">
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <Checkbox checked={!!search.in_stock} onCheckedChange={() => toggleFlag("in_stock")} />
          In stock only
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <Checkbox
            checked={!!search.has_discount}
            onCheckedChange={() => toggleFlag("has_discount")}
          />
          On sale / with discount
        </label>
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-border/60">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Catalog
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalResults} {totalResults === 1 ? "product" : "products"} available
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Mobile Filter Button */}
            <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="lg:hidden flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4" /> Filters
                  {activeFilters.length > 0 && (
                    <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                      {activeFilters.length}
                    </span>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] sm:w-[350px] overflow-y-auto">
                <SheetHeader className="mb-4">
                  <SheetTitle>Filters</SheetTitle>
                </SheetHeader>
                <FilterPanel />
              </SheetContent>
            </Sheet>

            {/* Sort Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline">Sort:</span>
              <Select
                value={search.sort ?? "newest"}
                onValueChange={(v) => update({ sort: v as Sort })}
              >
                <SelectTrigger className="w-[155px] sm:w-[180px] h-9 text-sm">
                  <SelectValue>{currentSortLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SORTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {sortLabels[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {activeFilters.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  setMinLocal("");
                  setMaxLocal("");
                  navigate({ search: {} as never });
                }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear all
              </Button>
            )}
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeFilters.length > 0 && (
          <div className="my-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Active filters:</span>
            {activeFilters.map((f, i) => (
              <PremiumBadge
                key={i}
                variant="outline"
                size="sm"
                className="flex items-center gap-1.5 cursor-pointer hover:bg-destructive/10 hover:text-destructive hover:border-destructive transition-colors"
                onClick={f.remove}
              >
                {f.label} <X className="h-3 w-3" />
              </PremiumBadge>
            ))}
          </div>
        )}

        <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
          {/* Desktop Filter Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 rounded-xl border border-border/60 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between pb-3 border-b border-border/40">
                <span className="text-sm font-semibold">Filter products</span>
                {activeFilters.length > 0 && (
                  <button
                    onClick={() => {
                      setSearchInput("");
                      setMinLocal("");
                      setMaxLocal("");
                      navigate({ search: {} as never });
                    }}
                    className="text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    Reset
                  </button>
                )}
              </div>
              <FilterPanel />
            </div>
          </aside>

          {/* Product Grid Area */}
          <div>
            {products.isLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <PremiumSkeletonProduct key={i} />
                ))}
              </div>
            ) : products.data?.items.length ? (
              <>
                <ProductGrid
                  products={products.data.items}
                  loading={false}
                  empty="No products match your filters."
                />
                {products.data.total > (products.data.limit || 24) && (
                  <div className="mt-10 flex items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      disabled={(search.page ?? 1) <= 1}
                      onClick={() =>
                        navigate({
                          search: (p: Search) => ({ ...p, page: (p.page ?? 1) - 1 }) as never,
                        })
                      }
                    >
                      Previous
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      Page {search.page ?? 1} of{" "}
                      {Math.ceil(products.data.total / (products.data.limit || 24))}
                    </span>
                    <Button
                      variant="outline"
                      disabled={
                        (search.page ?? 1) * (products.data.limit || 24) >= products.data.total
                      }
                      onClick={() =>
                        navigate({
                          search: (p: Search) => ({ ...p, page: (p.page ?? 1) + 1 }) as never,
                        })
                      }
                    >
                      Next
                    </Button>
                  </div>
                )}
              </>
            ) : search.category && activeFilters.length === 1 ? (
              <PremiumEmptyState
                title={`No published products in ${selectedCategoryObj?.name ?? "this category"} yet`}
                description="Products are published here once their authentic photographs are uploaded and verified. Explore our available catalog in the meantime."
                actionLabel="Browse available products"
                actionHref="/products"
                icon={Filter}
              />
            ) : (
              <PremiumEmptyState
                title="No products found"
                description="Try adjusting your filters or browse the full catalog."
                actionLabel="Clear all filters"
                actionHref="/products"
                icon={Filter}
              />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
