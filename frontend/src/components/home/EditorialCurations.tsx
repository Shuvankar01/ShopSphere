import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, ShieldCheck, ArrowUpRight } from "lucide-react";
import type { Banner } from "@/lib/api/banners";
import { resolveImageUrl } from "@/lib/media";

interface EditorialCurationsProps {
  banners?: Banner[];
}

export function EditorialCurations({ banners = [] }: EditorialCurationsProps) {
  // If active promotional banners exist beyond hero, use them
  const promoBanners = banners.filter((b) => b.is_active && b.is_currently_active);

  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {/* Editorial Story 1: Modern Tech & Workspace */}
      <div className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-white to-indigo-50/30 p-6 sm:p-8 transition-all hover:shadow-lg hover:border-indigo-200">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600/10 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-3 w-3" /> Tech Essentials
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Pro Audio & Productivity
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            High-fidelity wireless earbuds, precision peripherals, and modern display accessories.
          </p>
        </div>
        <div className="relative z-10 mt-6 pt-2">
          <Link
            to="/products"
            search={{ q: "audio" } as never}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            Explore workspace collection <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Editorial Story 2: Pure Living & Culinary */}
      <div className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50/80 via-white to-teal-50/30 p-6 sm:p-8 transition-all hover:shadow-lg hover:border-teal-200">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600/10 px-3 py-1 text-xs font-semibold text-teal-700">
            <Sparkles className="h-3 w-3" /> Home & Kitchen
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Modern Living Essentials
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Chef-grade nonstick cookware, ultrasonic aroma diffusers, and modular storage sets.
          </p>
        </div>
        <div className="relative z-10 mt-6 pt-2">
          <Link
            to="/products"
            search={{ q: "cookware" } as never}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-600 hover:text-teal-800 transition-colors"
          >
            Explore kitchen & home <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Editorial Story 3: Apparel & Lifestyle */}
      <div className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-rose-100 bg-gradient-to-br from-rose-50/80 via-white to-rose-50/30 p-6 sm:p-8 transition-all hover:shadow-lg hover:border-rose-200 md:col-span-2 lg:col-span-1">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/10 px-3 py-1 text-xs font-semibold text-rose-700">
            <Sparkles className="h-3 w-3" /> Apparel & Wear
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Comfort & Daily Motion
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            Breathable combed cotton tees, stretch denim, and cushioned urban running footwear.
          </p>
        </div>
        <div className="relative z-10 mt-6 pt-2">
          <Link
            to="/products"
            search={{ q: "cotton" } as never}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800 transition-colors"
          >
            Explore apparel catalog <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
