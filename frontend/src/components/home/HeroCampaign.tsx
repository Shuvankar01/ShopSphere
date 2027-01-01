import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import useEmblaCarousel from "embla-carousel-react";
import { resolveImageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import type { Banner } from "@/lib/api/banners";

interface HeroCampaignProps {
  banners: Banner[];
}

interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  imageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string;
}

const PLACEHOLDER_TITLES = new Set([
  "no image",
  "no image available",
  "image unavailable",
  "placeholder",
  "untitled",
  "none",
  "n/a",
]);

function isPlaceholderTitle(rawTitle?: string | null): boolean {
  const trimmed = (rawTitle ?? "").trim();
  return !trimmed || PLACEHOLDER_TITLES.has(trimmed.toLowerCase());
}

function sanitizeBannerTitle(rawTitle?: string | null): string {
  const trimmed = (rawTitle ?? "").trim();
  if (isPlaceholderTitle(trimmed)) {
    return "Curated Marketplace Essentials";
  }
  return trimmed;
}

const FALLBACK_SLIDES: HeroSlide[] = [
  {
    id: "fallback-marketplace",
    eyebrow: "Featured Campaign",
    title: "Discover independent sellers across every department",
    subtitle:
      "Transparent pricing, direct delivery, and a seamless marketplace experience on ShopSphere.",
    imageUrl: null,
    linkUrl: "/products",
    ctaLabel: "Explore catalog",
  },
  {
    id: "fallback-departments",
    eyebrow: "Curated Departments",
    title: "Electronics, computing, home essentials & apparel",
    subtitle: "Browse verified product departments organized for everyday shopping.",
    imageUrl: null,
    linkUrl: "/products",
    ctaLabel: "Browse departments",
  },
  {
    id: "fallback-protection",
    eyebrow: "Buyer Protection",
    title: "7-day returns on eligible items from delivery",
    subtitle: "Regular order status updates and direct marketplace support.",
    imageUrl: null,
    linkUrl: "/help",
    ctaLabel: "Learn more",
  },
];

export function HeroCampaign({ banners }: HeroCampaignProps) {
  const activeBanners = React.useMemo(() => {
    return banners.filter((b) => {
      if (!b.is_active || !b.is_currently_active) return false;
      const hasImage = Boolean(b.image_url && b.image_url.trim());
      const hasLink = Boolean(b.link_url && b.link_url.trim());
      if (isPlaceholderTitle(b.title) && !hasImage && !hasLink) return false;
      return true;
    });
  }, [banners]);

  const slides: HeroSlide[] = React.useMemo(() => {
    if (activeBanners.length === 0) {
      return FALLBACK_SLIDES;
    }
    return activeBanners.map((b) => ({
      id: b.id,
      eyebrow: "Featured Campaign",
      title: sanitizeBannerTitle(b.title),
      imageUrl: b.image_url ? (resolveImageUrl(b.image_url) ?? null) : null,
      linkUrl: b.link_url,
      ctaLabel: "Explore collection",
    }));
  }, [activeBanners]);

  const [failedImages, setFailedImages] = React.useState<Record<string, boolean>>({});
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);

  // Check prefers-reduced-motion
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener?.("change", handler);
    return () => mediaQuery.removeEventListener?.("change", handler);
  }, []);

  const total = slides.length;
  const hasMultiple = total > 1;

  // Use Embla Carousel
  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: hasMultiple,
    duration: prefersReducedMotion ? 0 : 25,
  });

  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);

  const onSelect = React.useCallback(() => {
    if (!emblaApi) return;
    setCurrentIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  React.useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  const scrollPrev = React.useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = React.useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  // Autoplay timer: 6 seconds, paused on hover, focus, tab hidden, or reduced-motion
  React.useEffect(() => {
    if (!hasMultiple || isPaused || prefersReducedMotion || !emblaApi) return;

    const timer = setInterval(() => {
      emblaApi.scrollNext();
    }, 6000);

    return () => clearInterval(timer);
  }, [hasMultiple, isPaused, prefersReducedMotion, emblaApi]);

  // Page visibility listener to pause autoplay when tab is hidden
  React.useEffect(() => {
    const onVisibilityChange = () => {
      setIsPaused(document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollNext();
    }
  };

  const markImageFailed = (slideId: string) => {
    setFailedImages((prev) => (prev[slideId] ? prev : { ...prev, [slideId]: true }));
  };

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Promotional campaign hero"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative overflow-hidden border-b border-border/60 bg-[#0F1322] text-white outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <div ref={emblaRef} className="overflow-hidden">
        <div className="flex">
          {slides.map((slide, index) => {
            const showImage = Boolean(slide.imageUrl) && !failedImages[slide.id];
            const isInternal = slide.linkUrl && slide.linkUrl.startsWith("/");

            return (
              <div
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${total}: ${slide.title}`}
                className="relative min-w-0 flex-[0_0_100%] min-h-[390px] sm:min-h-[380px] md:min-h-[400px] aspect-[16/9] sm:aspect-[21/9] md:aspect-[3/1] max-h-[480px] overflow-hidden"
              >
                {showImage ? (
                  <img
                    src={slide.imageUrl!}
                    alt={slide.title}
                    loading={index === 0 ? "eager" : "lazy"}
                    decoding={index === 0 ? "sync" : "async"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    onError={() => markImageFailed(slide.id)}
                    className={cn(
                      "h-full w-full object-cover object-center",
                      !prefersReducedMotion && "transition-transform duration-700",
                    )}
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="relative h-full w-full bg-gradient-to-br from-[#171A35] via-[#0F1322] to-[#111827]"
                  >
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_75%_at_50%_-15%,rgba(81,70,229,0.32),rgba(15,19,34,0))]" />
                    <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-teal-500/10 blur-3xl" />
                  </div>
                )}

                {/* Campaign Overlay */}
                <div
                  className={cn(
                    "absolute inset-0 flex items-center",
                    showImage
                      ? "bg-gradient-to-t from-[#0F1322]/90 via-[#0F1322]/45 to-transparent sm:bg-gradient-to-r sm:from-[#0F1322]/90 sm:via-[#0F1322]/55 sm:to-transparent"
                      : "",
                  )}
                >
                  <div className="mx-auto max-w-7xl w-full px-6 pt-8 pb-14 sm:px-16 sm:py-8 lg:px-20">
                    <div className="max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-600/30 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-200 backdrop-blur-xs">
                        <Sparkles className="h-3 w-3" aria-hidden="true" /> {slide.eyebrow}
                      </span>

                      {index === 0 ? (
                        <h1 className="mt-4 font-display text-[1.75rem] leading-[1.15] font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                          {slide.title}
                        </h1>
                      ) : (
                        <h2 className="mt-4 font-display text-[1.75rem] leading-[1.15] font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                          {slide.title}
                        </h2>
                      )}

                      {slide.subtitle && (
                        <p className="mt-3 max-w-xl text-sm text-[#CDD1E2] sm:text-base leading-relaxed">
                          {slide.subtitle}
                        </p>
                      )}

                      {slide.linkUrl && (
                        <div className="mt-6">
                          {isInternal ? (
                            <Link
                              to={slide.linkUrl as never}
                              className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-indigo-600/30 transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                              {slide.ctaLabel}
                              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                            </Link>
                          ) : (
                            <a
                              href={slide.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-indigo-600/30 transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                              {slide.ctaLabel}
                              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Manual Previous/Next Controls */}
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={scrollPrev}
            aria-label="Previous slide"
            className="hidden sm:flex absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md border border-white/15 shadow-lg transition-all hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={scrollNext}
            aria-label="Next slide"
            className="hidden sm:flex absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md border border-white/15 shadow-lg transition-all hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Indicators */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => emblaApi?.scrollTo(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === currentIndex ? "true" : undefined}
                className={cn(
                  "h-2 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
                  i === currentIndex
                    ? "w-7 bg-indigo-500 shadow-xs"
                    : "w-2 bg-white/40 hover:bg-white/70",
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
