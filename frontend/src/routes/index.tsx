import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Sparkles,
  Store,
  ShieldCheck,
  Truck,
  RefreshCw,
  Headphones,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { HeroCampaign } from "@/components/home/HeroCampaign";
import { CategoryDiscovery } from "@/components/home/CategoryDiscovery";
import { EditorialCurations } from "@/components/home/EditorialCurations";
import { ProductShelf } from "@/components/home/ProductShelf";
import { BrandShowcase } from "@/components/home/BrandShowcase";
import { categoriesApi } from "@/lib/api/categories";
import { brandsApi } from "@/lib/api/brands";
import { productsApi } from "@/lib/api/products";
import { bannersApi } from "@/lib/api/banners";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ShopSphere — Curated Multi-Vendor Marketplace" },
      {
        name: "description",
        content:
          "Discover genuine products from verified independent merchants. Transparent pricing, 7-day verified returns, and live delivery tracking.",
      },
      { property: "og:title", content: "ShopSphere — Curated Marketplace" },
      {
        property: "og:description",
        content: "Discover genuine products from verified independent merchants.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  // 1. Active Banners
  const banners = useQuery({
    queryKey: ["banners", "active"],
    queryFn: () => bannersApi.list(true),
  });

  // 2. Categories
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
  });

  // 3. Brands
  const brands = useQuery({
    queryKey: ["brands"],
    queryFn: () => brandsApi.list(),
  });

  // 4. Genuine Discounted Deals (where has_discount is true, image-eligible only)
  const deals = useQuery({
    queryKey: ["products", "deals"],
    queryFn: () =>
      productsApi.list({ has_discount: true, has_image: true, sort: "discount", limit: 4 }),
  });

  // 5. Popular Selections (image-eligible only)
  const popular = useQuery({
    queryKey: ["products", "popular"],
    queryFn: () => productsApi.list({ has_image: true, sort: "popularity", limit: 4 }),
  });

  // 6. Top Rated (genuine 4+ rating, image-eligible only)
  const topRated = useQuery({
    queryKey: ["products", "top-rated"],
    queryFn: () => productsApi.list({ has_image: true, sort: "rating", min_rating: 4, limit: 4 }),
  });

  // 7. New Arrivals (chronological newest products, image-eligible only)
  const newArrivals = useQuery({
    queryKey: ["products", "new-arrivals"],
    queryFn: () => productsApi.list({ has_image: true, sort: "newest", limit: 4 }),
  });

  return (
    <AppShell>
      {/* 1. Blue Announcement Strip (immediately below category navigation, above hero) */}
      <AnnouncementBar />

      {/* 2. Full-Width Dark Hero Campaign Carousel */}
      <HeroCampaign banners={banners.data ?? []} />

      {/* 3. Shop by Category Discovery Grid */}
      <section className="py-12 sm:py-16 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-8">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-indigo-600">
                <Store className="h-3.5 w-3.5" /> Departments
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground mt-1">
                Explore Categories
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                Discover products across our marketplace departments.
              </p>
            </div>
            <Link
              to="/products"
              className="text-xs sm:text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
            >
              All categories <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <CategoryDiscovery categories={categories.data ?? []} loading={categories.isLoading} />
        </div>
      </section>

      {/* 4. Editorial Curations & Showcase Stories */}
      <section className="py-12 sm:py-16 bg-[#F7F5F0]/60 border-y border-border/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3 w-3" /> Curated Discovery
            </span>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Editor's Marketplace Selections
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Thoughtfully arranged collections curated for functionality, design, and longevity.
            </p>
          </div>

          <EditorialCurations banners={banners.data ?? []} />
        </div>
      </section>

      {/* 5. Special Promotional Deals (Only rendered when genuine discount items exist) */}
      {deals.data?.items && deals.data.items.length > 0 && (
        <ProductShelf
          title="Promotional Selections"
          subtitle="Genuine price savings directly offered by marketplace sellers."
          badge="Special Savings"
          products={deals.data.items}
          loading={deals.isLoading}
          viewAllLink="/products"
          viewAllSearch={{ has_discount: true, sort: "discount" }}
          bgSurface="white"
        />
      )}

      {/* 6. Popular / Best Seller Selections */}
      <ProductShelf
        title="Popular Selections"
        subtitle="Customer favorites with the highest verified feedback across departments."
        badge="Trending"
        products={popular.data?.items ?? []}
        loading={popular.isLoading}
        viewAllLink="/products"
        viewAllSearch={{ sort: "popularity" }}
        bgSurface="lavender"
      />

      {/* 7. Top Rated Catalog Shelf */}
      {topRated.data?.items && topRated.data.items.length > 0 && (
        <ProductShelf
          title="Top Rated Products"
          subtitle="Customer-acclaimed items with verified customer review scores of 4.0 and above."
          badge="Customer Choice"
          products={topRated.data.items}
          loading={topRated.isLoading}
          viewAllLink="/products"
          viewAllSearch={{ sort: "rating", min_rating: 4 }}
          bgSurface="white"
        />
      )}

      {/* 8. New Arrivals Shelf */}
      <ProductShelf
        title="New Arrivals"
        subtitle="Recently added inventory from our independent merchant network."
        badge="Just Listed"
        products={newArrivals.data?.items ?? []}
        loading={newArrivals.isLoading}
        viewAllLink="/products"
        viewAllSearch={{ sort: "newest" }}
        bgSurface="mint"
      />

      {/* 9. Featured Brand Partners */}
      <BrandShowcase brands={brands.data ?? []} loading={brands.isLoading} />

      {/* 10. Verified Marketplace Pillars */}
      <section className="py-14 sm:py-16 bg-background border-t border-border/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-4 p-4 rounded-2xl border border-border/60 bg-card/50">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">
                  Standard Delivery
                </h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Flat ₹39 standard shipping with regular order tracking updates across India.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl border border-border/60 bg-card/50">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">Direct Merchants</h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Every order ships directly from verified independent sellers.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl border border-border/60 bg-card/50">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <RefreshCw className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">7-Day Returns</h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Eligible items can be returned within 7 days of confirmed delivery.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl border border-border/60 bg-card/50">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Headphones className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">
                  Dedicated Support
                </h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Direct ticket resolution and support from our marketplace team.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
