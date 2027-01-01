import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Category } from "@/lib/types";
import {
  buildDepartmentTree,
  getCategoryIcon,
  getDepartmentMeta,
} from "@/components/layout/categoryIcons";

interface CategoryDiscoveryProps {
  categories: Category[];
  loading?: boolean;
}

export function CategoryDiscovery({ categories, loading }: CategoryDiscoveryProps) {
  const [failedImages, setFailedImages] = React.useState<Record<string, boolean>>({});

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-2xl border border-border/50 bg-card animate-pulse"
          >
            <div className="aspect-[4/3] w-full bg-muted/70" />
            <div className="p-4 space-y-2">
              <div className="h-4 w-2/3 rounded bg-muted" />
              <div className="h-3 w-full rounded bg-muted/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const { departments } = buildDepartmentTree(categories);
  const displayCategories = departments.slice(0, 9);

  if (displayCategories.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-3">
      {displayCategories.map((cat) => {
        const meta = getDepartmentMeta(cat);
        const Icon = getCategoryIcon(cat);
        const imgKey = meta?.slug ?? cat.id;
        const showImage = Boolean(meta?.imageUrl) && !failedImages[imgKey];

        return (
          <Link
            key={cat.id}
            to="/products"
            search={{ category: cat.slug || cat.id } as never}
            className={cn(
              "group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0",
              meta?.borderHover ?? "hover:border-primary/40",
            )}
          >
            {/* Visual Department Image Frame (4:3, reserved space prevents CLS) */}
            <div
              className={cn(
                "relative aspect-[4/3] w-full overflow-hidden",
                meta?.surfaceTint ?? "bg-muted/40",
              )}
            >
              {showImage ? (
                <img
                  src={meta!.imageUrl}
                  alt={meta!.imageAlt}
                  loading="lazy"
                  decoding="async"
                  width={640}
                  height={480}
                  onError={() => setFailedImages((prev) => ({ ...prev, [imgKey]: true }))}
                  className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <div
                    className={cn(
                      "flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm",
                      meta?.accentText ?? "text-primary",
                    )}
                  >
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </div>
                </div>
              )}

              {/* Subtle icon badge overlay */}
              <div
                className={cn(
                  "absolute left-2.5 top-2.5 sm:left-3 sm:top-3 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-white/92 shadow-sm backdrop-blur-xs border border-white/60",
                  meta?.accentText ?? "text-primary",
                )}
              >
                <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
              </div>
            </div>

            {/* Department Metadata */}
            <div className="flex flex-1 flex-col justify-between p-3 sm:p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm sm:text-base font-bold leading-snug text-foreground group-hover:text-primary transition-colors">
                    {cat.name}
                  </h3>
                  <ArrowRight
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none"
                  />
                </div>
                <p className="mt-1 text-[11px] sm:text-xs leading-relaxed text-muted-foreground line-clamp-2">
                  {cat.description || meta?.description || "Explore curated products"}
                </p>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
