import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, X, Loader2, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { productsApi } from "@/lib/api/products";
import { cn } from "@/lib/utils";

interface SearchComboboxProps {
  className?: string;
  onSearchComplete?: () => void;
  placeholder?: string;
  ariaLabel?: string;
}

export function SearchCombobox({
  className,
  onSearchComplete,
  placeholder = "Search products, brands, essentials…",
  ariaLabel = "Search products",
}: SearchComboboxProps) {
  const navigate = useNavigate();
  const [q, setQ] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [isOpen, setIsOpen] = React.useState(false);
  const [selectedIndex, setSelectedIndex] = React.useState(-1);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [isMac, setIsMac] = React.useState(false);

  React.useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  // Debounce input value for autocomplete (250ms)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(q.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  // Query real API suggestions
  const { data: suggestions = [], isFetching } = useQuery({
    queryKey: ["search-suggestions", debouncedQ],
    queryFn: () => productsApi.suggestions(debouncedQ),
    enabled: debouncedQ.length >= 2,
    staleTime: 60 * 1000,
  });

  // Global Ctrl+K / Cmd+K shortcut listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        // Only trigger if user is not already typing in another input / textarea
        const activeEl = document.activeElement;
        const isInputField =
          activeEl?.tagName === "INPUT" ||
          activeEl?.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement)?.isContentEditable;

        if (!isInputField) {
          e.preventDefault();
          inputRef.current?.focus();
          setIsOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Handle outside click
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const executeSearch = (searchTerm: string) => {
    setIsOpen(false);
    navigate({
      to: "/products",
      search: { q: searchTerm || undefined } as never,
    });
    onSearchComplete?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex >= 0 && suggestions[selectedIndex]) {
      executeSearch(suggestions[selectedIndex]);
    } else {
      executeSearch(q);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === "ArrowDown" && suggestions.length > 0) {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setSelectedIndex(-1);
    }
  };

  const clearQuery = () => {
    setQ("");
    setDebouncedQ("");
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <form onSubmit={handleSubmit} className="relative w-full">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary"
        />
        <Input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            if (q.trim().length >= 2) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={isOpen && suggestions.length > 0}
          aria-controls={isOpen && suggestions.length > 0 ? "search-suggestions-list" : undefined}
          aria-activedescendant={
            isOpen && selectedIndex >= 0 ? `search-suggestion-${selectedIndex}` : undefined
          }
          role="combobox"
          className="h-10 w-full pl-10 pr-20 rounded-full border border-border/80 bg-background/90 text-xs sm:text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary shadow-2xs transition-all"
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : q ? (
            <button
              type="button"
              onClick={clearQuery}
              className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
              aria-label="Clear search input"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd
              aria-label={isMac ? "Command K" : "Control K"}
              className="hidden lg:inline-flex h-5 select-none items-center gap-0.5 rounded border border-border/60 bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground"
            >
              {isMac ? "⌘ K" : "Ctrl K"}
            </kbd>
          )}
        </div>
      </form>

      {/* Suggestion Dropdown */}
      {isOpen && debouncedQ.length >= 2 && (
        <div
          id="search-suggestions-list"
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full mt-2 z-50 overflow-hidden rounded-2xl border border-border/80 bg-popover/95 p-2 shadow-2xl backdrop-blur-xl animate-in fade-in-50 zoom-in-95 duration-150"
        >
          {suggestions.length > 0 ? (
            <>
              <div className="px-3 py-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Matching Products
              </div>
              <ul className="space-y-0.5">
                {suggestions.map((suggestion, idx) => {
                  const isSelected = idx === selectedIndex;
                  return (
                    <li
                      key={idx}
                      id={`search-suggestion-${idx}`}
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setQ(suggestion);
                        executeSearch(suggestion);
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm rounded-xl cursor-pointer transition-colors",
                        isSelected
                          ? "bg-primary text-primary-foreground font-medium shadow-xs"
                          : "hover:bg-muted text-foreground",
                      )}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <Search
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            isSelected ? "text-primary-foreground" : "text-muted-foreground",
                          )}
                        />
                        <span className="truncate">{suggestion}</span>
                      </div>
                      <ArrowRight
                        className={cn("h-3 w-3 shrink-0 opacity-60", isSelected && "opacity-100")}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : !isFetching ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No matching products found for "{debouncedQ}"
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
