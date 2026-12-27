import { ProductCard } from "./ProductCard";
import { PremiumSkeletonProduct } from "@/components/ui/premium";
import { cn } from "@/lib/utils";
import type { Product } from "@/lib/types";

export interface ProductGridProps {
  products?: Product[];
  loading?: boolean;
  empty?: string;
  className?: string;
}

export function ProductGrid({
  products,
  loading,
  empty = "No products found.",
  className,
}: ProductGridProps) {
  if (loading) {
    return (
      <div
        className={cn(
          "grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-5",
          className,
        )}
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <PremiumSkeletonProduct key={i} />
        ))}
      </div>
    );
  }

  if (!products?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-12 text-center text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-5",
        className,
      )}
    >
      {products.map((p, idx) => (
        <ProductCard key={p.id} product={p} priority={idx < 4} />
      ))}
    </div>
  );
}
