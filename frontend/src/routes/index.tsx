import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ShieldCheck, Truck, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProductGrid } from "@/components/products/ProductGrid";
import { Button } from "@/components/ui/button";
import { categoriesApi } from "@/lib/api/categories";
import { productsApi } from "@/lib/api/products";

// Deterministic hero still-life built from the existing local catalog assets.
// Keeping it static avoids layout shift and guarantees the four panels are
// never blank while the featured-products request is in flight.
const HERO_PANELS = [
  {
    src: "/images/products/electronics/smartphone-novax.svg",
    alt: "NovaTech Nova X smartphone",
    label: "Mobile",
  },
  {
    src: "/images/products/computers/laptop-probook14.svg",
    alt: "Vertex ProBook 14 laptop",
    label: "Computing",
  },
  {
    src: "/images/products/footwear/sneakers-urban.svg",
    alt: "Stride Urban sneakers",
    label: "Footwear",
  },
  {
    src: "/images/products/home/blender-quickblend.svg",
    alt: "Hearthly QuickBlend mixer",
    label: "Home",
  },
] as const;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ShopSphere — Modern marketplace" },
      {
        name: "description",
        content: "Discover curated products from verified sellers. Fast shipping, secure checkout.",
      },
      { property: "og:title", content: "ShopSphere — Modern marketplace" },
      { property: "og:description", content: "Discover curated products from verified sellers." },
    ],
  }),
  component: Home,
});

function Home() {
  const featured = useQuery({
    queryKey: ["products", "featured"],
    queryFn: () => productsApi.list({ sort: "rating", limit: 8 }),
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
  });

  return (
    <AppShell>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-background via-background to-accent/10" />
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-2 md:py-28 lg:px-8">
          <div className="flex flex-col justify-center">
            <span className="mb-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent-foreground">
              <Sparkles className="h-3 w-3" /> New season drops
            </span>
            <h1 className="font-display text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
              Commerce that <span className="text-accent">just works.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">
              ShopSphere connects customers with independent sellers — from discovery to delivery,
              every step is fast, secure, and built for scale.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/products">
                <Button size="lg" className="gap-2">
                  Shop the catalog <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/register">
                <Button size="lg" variant="outline">
                  Become a seller
                </Button>
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-accent" /> Free shipping over $50
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-accent" /> Buyer protection
              </div>
            </div>
          </div>
          <div className="relative hidden md:block">
            <div className="relative aspect-square overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-muted via-background to-accent/20 shadow-xl">
              <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-3 p-4 sm:p-6">
                {HERO_PANELS.map((panel) => (
                  <div
                    key={panel.src}
                    className="group/panel relative overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm"
                  >
                    <img
                      src={panel.src}
                      alt={panel.alt}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover/panel:scale-105"
                    />
                    <span className="absolute inset-x-2 bottom-2 rounded-lg bg-background/85 px-2 py-1 text-[10px] font-medium text-foreground backdrop-blur-sm">
                      {panel.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold">Shop by category</h2>
            <p className="mt-1 text-sm text-muted-foreground">Find what you love, faster.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-2xl bg-muted" />
              ))
            : categories.data?.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  to="/products"
                  search={{ category: c.id } as never}
                  className="group flex aspect-square flex-col items-center justify-center rounded-2xl border border-border/60 bg-card p-4 text-center transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md"
                >
                  <span className="text-sm font-medium group-hover:text-accent">{c.name}</span>
                </Link>
              ))}
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold">Top rated</h2>
            <p className="mt-1 text-sm text-muted-foreground">Hand-picked by the community.</p>
          </div>
          <Link to="/products" className="text-sm font-medium text-accent hover:underline">
            View all →
          </Link>
        </div>
        <ProductGrid
          products={featured.data?.items}
          loading={featured.isLoading}
          empty="No products yet — start the FastAPI backend and seed some products."
        />
      </section>
    </AppShell>
  );
}
