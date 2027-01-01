import { Link } from "@tanstack/react-router";
import { Sparkles, ArrowRight, ShieldCheck, Tag } from "lucide-react";
import { ProductGrid } from "@/components/products/ProductGrid";
import { PremiumSectionHeader } from "@/components/ui/premium";
import type { Product } from "@/lib/types";

interface ProductShelfProps {
  title: string;
  subtitle?: string;
  badge?: string;
  products?: Product[];
  loading?: boolean;
  viewAllLink?: string;
  viewAllSearch?: Record<string, unknown>;
  emptyText?: string;
  bgSurface?: "white" | "warm" | "lavender" | "mint";
}

export function ProductShelf({
  title,
  subtitle,
  badge,
  products = [],
  loading = false,
  viewAllLink = "/products",
  viewAllSearch,
  emptyText = "No products found in this collection.",
  bgSurface = "white",
}: ProductShelfProps) {
  // If not loading and no items, do not render an empty shelf that clutters the UI
  if (!loading && products.length === 0) {
    return null;
  }

  const surfaceClasses = {
    white: "bg-background",
    warm: "bg-[#F7F5F0]/60 border-y border-border/40",
    lavender: "bg-[#F1F0FF]/50 border-y border-indigo-100/60",
    mint: "bg-[#EAF7F4]/50 border-y border-teal-100/60",
  }[bgSurface];

  return (
    <section className={`py-12 sm:py-16 ${surfaceClasses}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            {badge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
                <Sparkles className="h-3 w-3" /> {badge}
              </span>
            )}
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm max-w-2xl">{subtitle}</p>
            )}
          </div>

          {viewAllLink && (
            <Link
              to={viewAllLink as never}
              search={viewAllSearch as never}
              className="group inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-primary hover:text-primary/80 transition-colors shrink-0"
            >
              Browse all{" "}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>

        <ProductGrid products={products} loading={loading} empty={emptyText} />
      </div>
    </section>
  );
}
