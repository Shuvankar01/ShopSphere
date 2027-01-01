import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Layers, Sparkles, ShoppingBag, ArrowRight } from "lucide-react";
import { categoriesApi } from "@/lib/api/categories";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";
import { buildDepartmentTree, getCategoryIcon, getDepartmentMeta } from "./categoryIcons";

interface CategoryNavigationProps {
  className?: string;
  isScrolled?: boolean;
}

export function CategoryNavigation({ className, isScrolled }: CategoryNavigationProps) {
  const [activeMenuId, setActiveMenuId] = React.useState<string | null>(null);
  const [menuLeft, setMenuLeft] = React.useState<number>(16);
  const [failedImages, setFailedImages] = React.useState<Record<string, boolean>>({});
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const currentCategoryParam = useRouterState({
    select: (s) => (s.location.search as { category?: string })?.category,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(),
    staleTime: 5 * 60 * 1000,
  });

  const { departments: topLevelCategories, childrenByParent: subcategoryMap } = React.useMemo(
    () => buildDepartmentTree(categories),
    [categories],
  );

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = React.useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setActiveMenuId(null);
    }, 160);
  }, [clearCloseTimer]);

  React.useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  const openMenuFor = React.useCallback(
    (categoryId: string, triggerEl?: HTMLButtonElement | null) => {
      clearCloseTimer();
      if (triggerEl && containerRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const triggerRect = triggerEl.getBoundingClientRect();
        const panelWidth = Math.min(590, Math.max(320, containerRect.width - 32));
        const rawLeft = triggerRect.left - containerRect.left;
        const maxLeft = Math.max(16, containerRect.width - panelWidth - 16);
        setMenuLeft(Math.max(16, Math.min(rawLeft, maxLeft)));
      } else {
        setMenuLeft(16);
      }
      setActiveMenuId(categoryId);
    },
    [clearCloseTimer],
  );

  // Close dropdown on outside click
  React.useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Close dropdown on Escape key and restore focus to trigger
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeMenuId) {
        const trigger = triggerRefs.current[activeMenuId];
        setActiveMenuId(null);
        trigger?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeMenuId]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, categoryId: string) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      openMenuFor(categoryId, e.currentTarget);
      requestAnimationFrame(() => {
        const panel = document.getElementById(`dept-menu-${categoryId}`);
        const firstLink = panel?.querySelector<HTMLAnchorElement>("a[role='menuitem']");
        firstLink?.focus();
      });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (activeMenuId === categoryId) {
        setActiveMenuId(null);
      } else {
        openMenuFor(categoryId, e.currentTarget);
      }
    }
  };

  const activeCategory: Category | null =
    topLevelCategories.find((c) => c.id === activeMenuId) ?? null;
  const activeSubcategories = activeCategory ? (subcategoryMap[activeCategory.id] ?? []) : [];
  const activeMeta = activeCategory ? getDepartmentMeta(activeCategory) : null;
  const ActiveIcon = activeCategory ? getCategoryIcon(activeCategory) : Layers;

  // When no categories exist yet, render minimal catalog navigation
  if (topLevelCategories.length === 0) {
    return (
      <div
        className={cn(
          "border-t border-border/40 bg-card/60 backdrop-blur-xs hidden md:block",
          className,
        )}
      >
        <div className="mx-auto flex h-10 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8 text-xs font-medium">
          <Link
            to="/products"
            className="flex items-center gap-1.5 text-foreground hover:text-primary transition-colors"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-primary" />
            <span>All Products</span>
          </Link>
          <span className="text-muted-foreground/40">|</span>
          <span className="text-muted-foreground">Discover marketplace products</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseLeave={scheduleClose}
      className={cn(
        "relative border-t border-border/40 bg-card/85 backdrop-blur-md hidden md:block transition-shadow duration-200",
        isScrolled && "shadow-xs",
        className,
      )}
    >
      <div className="mx-auto flex h-10 max-w-[1440px] items-center justify-between gap-2 px-3 lg:px-5 xl:px-6">
        <nav
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scrollbar-none py-1"
          aria-label="Category navigation"
        >
          {/* All Departments link */}
          <Link
            to="/products"
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              pathname === "/products" && !currentCategoryParam && !activeMenuId
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
            )}
          >
            <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="hidden min-[1280px]:inline">All Departments</span>
            <span className="min-[1280px]:hidden">All</span>
          </Link>

          <div className="h-4 w-px bg-border/60 mx-1 shrink-0" aria-hidden="true" />

          {/* Exactly 9 Parent Departments (dynamic from DB, canonical order) */}
          {topLevelCategories.map((category) => {
            const subcategories = subcategoryMap[category.id] || [];
            const hasSubcategories = subcategories.length > 0;
            const isOpen = activeMenuId === category.id;
            const isActiveRoute =
              currentCategoryParam === category.id ||
              (category.slug != null && currentCategoryParam === category.slug) ||
              subcategories.some(
                (s) =>
                  currentCategoryParam === s.id ||
                  (s.slug != null && currentCategoryParam === s.slug),
              );

            return (
              <div
                key={category.id}
                className="shrink-0"
                onMouseEnter={() => {
                  if (hasSubcategories) {
                    openMenuFor(category.id, triggerRefs.current[category.id]);
                  } else {
                    clearCloseTimer();
                    setActiveMenuId(null);
                  }
                }}
              >
                {hasSubcategories ? (
                  <button
                    ref={(el) => {
                      triggerRefs.current[category.id] = el;
                    }}
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    aria-controls={`dept-menu-${category.id}`}
                    onClick={(e) =>
                      isOpen ? setActiveMenuId(null) : openMenuFor(category.id, e.currentTarget)
                    }
                    onKeyDown={(e) => handleTriggerKeyDown(e, category.id)}
                    className={cn(
                      "flex items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 xl:px-2 py-1 text-[11px] xl:text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer",
                      isOpen
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : isActiveRoute
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span>{category.name}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        "h-3 w-3 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                        isOpen && "rotate-180",
                      )}
                    />
                  </button>
                ) : (
                  <Link
                    to="/products"
                    search={{ category: category.slug || category.id } as never}
                    onClick={() => setActiveMenuId(null)}
                    className={cn(
                      "flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 xl:px-2 py-1 text-[11px] xl:text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      isActiveRoute
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-foreground/85 hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span>{category.name}</span>
                  </Link>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right helper links — shown inline on wide screens, always present in footer & mobile drawer */}
        <div className="hidden min-[1560px]:flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground pl-2 border-l border-border/50">
          <Link
            to="/seller/apply"
            className="hover:text-primary transition-colors flex items-center gap-1 font-medium whitespace-nowrap"
          >
            <Sparkles className="h-3 w-3 text-amber-500" aria-hidden="true" />
            <span>Become a Seller</span>
          </Link>
          <span aria-hidden="true" className="text-border">
            ·
          </span>
          <Link to="/help" className="hover:text-foreground transition-colors whitespace-nowrap">
            Help Center
          </Link>
        </div>
      </div>

      {/* Compact Desktop Mega-Menu Panel (rendered outside overflow-x-auto <nav> so never clipped) */}
      {activeCategory && activeSubcategories.length > 0 && (
        <div
          id={`dept-menu-${activeCategory.id}`}
          role="menu"
          aria-label={`${activeCategory.name} Subcategories`}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleClose}
          style={{ left: `${menuLeft}px` }}
          className="absolute top-full mt-1 z-50 w-[min(590px,calc(100vw-2rem))] origin-top-left rounded-2xl border border-border/80 bg-popover shadow-2xl shadow-slate-900/12 backdrop-blur-xl overflow-hidden animate-in fade-in-0 slide-in-from-top-1 duration-150 motion-reduce:animate-none"
        >
          <div className="grid sm:grid-cols-[190px_1fr]">
            {/* Visual Department Preview Panel */}
            <div
              className={cn(
                "hidden sm:flex flex-col justify-between p-3.5 border-r border-border/60",
                activeMeta?.surfaceTint ?? "bg-muted/40",
              )}
            >
              <div>
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border/50 bg-muted">
                  {activeMeta?.imageUrl && !failedImages[activeMeta.slug] ? (
                    <img
                      src={activeMeta.imageUrl}
                      alt={activeMeta.imageAlt}
                      loading="eager"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [activeMeta.slug]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ActiveIcon
                        className={cn("h-8 w-8", activeMeta?.accentText ?? "text-primary")}
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>
                <p className="mt-2.5 font-display text-sm font-bold text-foreground leading-snug">
                  {activeCategory.name}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
                  {activeCategory.description ||
                    activeMeta?.description ||
                    "Explore products in this department."}
                </p>
              </div>
              <Link
                to="/products"
                search={{ category: activeCategory.slug || activeCategory.id } as never}
                onClick={() => setActiveMenuId(null)}
                role="menuitem"
                className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                <span>View All {activeCategory.name}</span>
                <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            {/* Subcategories List */}
            <div className="p-3.5">
              <div className="flex items-center justify-between border-b border-border/60 pb-2 mb-2.5">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-foreground">
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-md",
                      activeMeta?.iconBg ?? "bg-primary/10 text-primary",
                    )}
                  >
                    <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  {activeCategory.name}
                </span>
                <Link
                  to="/products"
                  search={{ category: activeCategory.slug || activeCategory.id } as never}
                  onClick={() => setActiveMenuId(null)}
                  className="sm:hidden inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline"
                >
                  View all <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                </Link>
                <span className="hidden sm:inline text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {activeSubcategories.length}{" "}
                  {activeSubcategories.length === 1 ? "Category" : "Categories"}
                </span>
              </div>

              <div
                className={cn(
                  "grid gap-1",
                  activeSubcategories.length > 5 ? "grid-cols-2" : "grid-cols-1",
                )}
              >
                {activeSubcategories.map((sub) => (
                  <Link
                    key={sub.id}
                    to="/products"
                    search={{ category: sub.slug || sub.id } as never}
                    onClick={() => setActiveMenuId(null)}
                    role="menuitem"
                    className="group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-foreground/90 transition-colors hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="truncate">{sub.name}</span>
                    <ArrowRight
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none"
                    />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
