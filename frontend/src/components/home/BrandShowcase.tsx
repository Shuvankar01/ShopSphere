import { Link } from "@tanstack/react-router";
import { ArrowRight, Award } from "lucide-react";
import type { Brand } from "@/lib/types";

interface BrandShowcaseProps {
  brands: Brand[];
  loading?: boolean;
}

export function BrandShowcase({ brands, loading }: BrandShowcaseProps) {
  if (loading) {
    return (
      <section className="py-12 border-t border-border/50 bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="h-6 w-48 bg-muted animate-pulse rounded mb-6" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-20 bg-muted/50 animate-pulse rounded-xl" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  const activeBrands = brands.filter((b) => b.is_active);
  if (activeBrands.length === 0) return null;

  return (
    <section className="py-12 border-t border-border/50 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Award className="h-3.5 w-3.5 text-indigo-500" /> Merchant Partners
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-foreground mt-1">
              Featured Brands
            </h2>
          </div>
          <Link
            to="/products"
            className="text-xs sm:text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            All brands <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
          {activeBrands.slice(0, 12).map((brand) => (
            <Link
              key={brand.id}
              to="/products"
              search={{ brand_id: brand.id } as never}
              className="group flex flex-col items-center justify-center rounded-2xl border border-border/70 bg-card p-4 text-center transition-all hover:border-primary/60 hover:shadow-sm hover:-translate-y-0.5"
            >
              <span className="font-display text-sm font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-1">
                {brand.name}
              </span>
              <span className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                {brand.description || "Official Partner"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
