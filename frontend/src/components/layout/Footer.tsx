import { Link } from "@tanstack/react-router";
import {
  Store,
  Truck,
  ShieldCheck,
  Star,
  Calendar,
  HelpCircle,
  Package,
  Layers,
  ArrowRight,
  Sparkles,
  Heart,
  Lock,
} from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[rgba(255,255,255,0.12)] bg-[#171A35] text-[#FFFFFF]">
      {/* Top Value Proposition Strip */}
      <div className="border-b border-[rgba(255,255,255,0.08)] bg-[#101326]/60">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
              <Truck className="h-5 w-5 text-indigo-400" />
            </div>
            <div>
              <h5 className="font-display text-sm font-semibold tracking-tight text-white">
                Tracked Delivery
              </h5>
              <p className="text-xs text-[#CDD1E2]">Dispatched directly by marketplace sellers</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-accent">
              <ShieldCheck className="h-5 w-5 text-teal-400" />
            </div>
            <div>
              <h5 className="font-display text-sm font-semibold tracking-tight text-white">
                Buyer Protection
              </h5>
              <p className="text-xs text-[#CDD1E2]">Order dispatch updates & secure checkout</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/20 text-warning">
              <Star className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <h5 className="font-display text-sm font-semibold tracking-tight text-white">
                Verified Reviews
              </h5>
              <p className="text-xs text-[#CDD1E2]">Ratings strictly from confirmed buyers</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/20 text-secondary">
              <Calendar className="h-5 w-5 text-rose-400" />
            </div>
            <div>
              <h5 className="font-display text-sm font-semibold tracking-tight text-white">
                7-Day Returns
              </h5>
              <p className="text-xs text-[#CDD1E2]">Eligible return window from actual delivery</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main 5-Column Navigation Grid */}
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-5 lg:px-8">
        {/* Col 1: ShopSphere Identity */}
        <div className="flex flex-col gap-4 lg:col-span-1">
          <Link
            to="/"
            className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-md w-fit"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Store className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-white">
              ShopSphere
            </span>
          </Link>
          <p className="text-xs leading-relaxed text-[#CDD1E2]">
            Curated multi-vendor marketplace connecting discerning buyers with independent sellers
            across India.
          </p>
          <div className="mt-2 flex flex-col gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-indigo-300 font-medium">
              <Sparkles className="h-3.5 w-3.5" /> Modern Editorial Commerce
            </span>
          </div>
        </div>

        {/* Col 2: Shop Department */}
        <div>
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-indigo-300">
            Shop Catalog
          </h4>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li>
              <Link
                to="/products"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
              >
                All Products
              </Link>
            </li>
            <li>
              <Link
                to="/"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
              >
                Today's Deals
              </Link>
            </li>
            <li>
              <Link
                to="/products"
                search={{ sort: "rating" }}
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
              >
                Top Rated Collections
              </Link>
            </li>
            <li>
              <Link
                to="/products"
                search={{ sort: "newest" }}
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
              >
                New Arrivals
              </Link>
            </li>
          </ul>
        </div>

        {/* Col 3: Customer Care */}
        <div>
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-teal-300">
            Customer Care
          </h4>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li>
              <Link
                to="/orders"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-teal-400 rounded"
              >
                Track Your Orders
              </Link>
            </li>
            <li>
              <Link
                to="/help"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-teal-400 rounded"
              >
                Help & Return Policy (7 Days)
              </Link>
            </li>
            <li>
              <Link
                to="/support/tickets"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-teal-400 rounded"
              >
                Support Tickets
              </Link>
            </li>
            <li>
              <Link
                to="/wishlist"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-teal-400 rounded"
              >
                Saved Wishlist & Comparison
              </Link>
            </li>
          </ul>
        </div>

        {/* Col 4: Sell on ShopSphere */}
        <div>
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">
            Seller Network
          </h4>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li>
              <Link
                to="/seller/apply"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 rounded font-medium"
              >
                Apply to Sell
              </Link>
            </li>
            <li>
              <Link
                to="/seller/dashboard"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 rounded"
              >
                Seller Hub Dashboard
              </Link>
            </li>
            <li>
              <Link
                to="/seller/products"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 rounded"
              >
                Catalog & Listings
              </Link>
            </li>
            <li>
              <Link
                to="/seller/inventory"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 rounded"
              >
                Inventory Management
              </Link>
            </li>
            <li>
              <Link
                to="/seller/orders"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 rounded"
              >
                Merchant Dispatch
              </Link>
            </li>
          </ul>
        </div>

        {/* Col 5: Account & Governance */}
        <div>
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
            Account & Safety
          </h4>
          <ul className="mt-4 space-y-2.5 text-xs">
            <li>
              <Link
                to="/profile"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded"
              >
                User Profile & Addresses
              </Link>
            </li>
            <li>
              <Link
                to="/login"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded"
              >
                Merchant & Customer Login
              </Link>
            </li>
            <li>
              <Link
                to="/register"
                className="text-[#CDD1E2] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded"
              >
                Register Account
              </Link>
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom Legal & Copyright Strip */}
      <div className="border-t border-[rgba(255,255,255,0.08)] bg-[#101326] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#CDD1E2]/70 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
            <span>
              © {new Date().getFullYear()} ShopSphere Marketplace Inc. All rights reserved.
            </span>
          </div>

          <div className="flex items-center gap-5 text-xs text-[#CDD1E2]">
            <Link
              to="/help"
              hash="privacy"
              className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
            >
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <Link
              to="/help"
              className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
            >
              Terms of Service
            </Link>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <Link
              to="/help"
              className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 rounded"
            >
              Returns Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
