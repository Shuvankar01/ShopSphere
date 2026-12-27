import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProductImageProps {
  src?: string | null;
  alt: string;
  aspect?: "square" | "portrait" | "landscape";
  loading?: "lazy" | "eager";
  priority?: boolean;
  className?: string;
  sizes?: string;
}

const DEFAULT_FALLBACK = "/images/placeholders/product.jpg";

const ASPECT_MAP: Record<string, string> = {
  square: "aspect-[1/1]",
  portrait: "aspect-[4/5]",
  landscape: "aspect-[16/9]",
};

export function ProductImage({
  src,
  alt,
  aspect = "square",
  loading = "lazy",
  priority = false,
  className,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
}: ProductImageProps) {
  const [hasError, setHasError] = React.useState(false);
  const attemptedFallback = React.useRef(false);

  // Reset error state when src changes
  React.useEffect(() => {
    setHasError(false);
    attemptedFallback.current = false;
  }, [src]);

  const displaySrc = !src || hasError ? DEFAULT_FALLBACK : src;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-muted/60",
        ASPECT_MAP[aspect] || ASPECT_MAP.square,
      )}
    >
      <img
        src={displaySrc}
        alt={alt || "Product image"}
        loading={priority ? "eager" : loading}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        sizes={sizes}
        width={aspect === "portrait" ? 400 : aspect === "landscape" ? 800 : 400}
        height={aspect === "portrait" ? 500 : aspect === "landscape" ? 450 : 400}
        onError={() => {
          // Avoid infinite error loop if the fallback also fails
          if (!attemptedFallback.current) {
            attemptedFallback.current = true;
            setHasError(true);
          }
        }}
        className={cn(
          "h-full w-full object-contain object-center transition-opacity duration-300",
          className,
        )}
      />
    </div>
  );
}
