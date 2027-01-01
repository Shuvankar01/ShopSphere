import {
  Laptop,
  Shirt,
  Footprints,
  ShoppingBag,
  Home as HomeIcon,
  Dumbbell,
  Sparkles,
  UtensilsCrossed,
  BookOpen,
  Store,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "@/lib/types";

export interface DepartmentMeta {
  slug: string;
  name: string;
  order: number;
  icon: LucideIcon;
  imageUrl: string;
  imageAlt: string;
  description: string;
  accentText: string;
  surfaceTint: string;
  iconBg: string;
  borderHover: string;
  badgeClass: string;
}

export const NINE_DEPARTMENTS: Record<string, DepartmentMeta> = {
  "electronics-and-computers": {
    slug: "electronics-and-computers",
    name: "Electronics & Computers",
    order: 1,
    icon: Laptop,
    imageUrl: "/images/categories/electronics-and-computers.jpg",
    imageAlt: "Laptop, wireless headphones, smartphone and smartwatch arranged cleanly",
    description: "Laptops, audio, smartphones, monitors and smart devices",
    accentText: "text-indigo-600 dark:text-indigo-400",
    surfaceTint: "bg-indigo-50/75",
    iconBg: "bg-indigo-100/90 text-indigo-700",
    borderHover: "hover:border-indigo-300/90",
    badgeClass: "bg-indigo-100/80 text-indigo-700",
  },
  "clothing-and-fashion": {
    slug: "clothing-and-fashion",
    name: "Clothing & Fashion",
    order: 2,
    icon: Shirt,
    imageUrl: "/images/categories/clothing-and-fashion.jpg",
    imageAlt: "Folded cotton shirts, knit hoodie and denim jacket on linen surface",
    description: "Men's, women's and kids' apparel, hoodies, jeans and everyday wear",
    accentText: "text-rose-600 dark:text-rose-400",
    surfaceTint: "bg-rose-50/75",
    iconBg: "bg-rose-100/90 text-rose-700",
    borderHover: "hover:border-rose-300/90",
    badgeClass: "bg-rose-100/80 text-rose-700",
  },
  footwear: {
    slug: "footwear",
    name: "Footwear",
    order: 3,
    icon: Footprints,
    imageUrl: "/images/categories/footwear.jpg",
    imageAlt: "Minimalist white sneakers and casual suede loafers on stone pedestal",
    description: "Sneakers, running shoes, casual footwear and sandals",
    accentText: "text-amber-600 dark:text-amber-400",
    surfaceTint: "bg-amber-50/75",
    iconBg: "bg-amber-100/90 text-amber-700",
    borderHover: "hover:border-amber-300/90",
    badgeClass: "bg-amber-100/80 text-amber-700",
  },
  "bags-and-accessories": {
    slug: "bags-and-accessories",
    name: "Bags & Accessories",
    order: 4,
    icon: ShoppingBag,
    imageUrl: "/images/categories/bags-and-accessories.jpg",
    imageAlt: "Charcoal canvas backpack, leather wallet, sunglasses and travel pouch",
    description: "Backpacks, wallets, sunglasses, travel gear and everyday carry",
    accentText: "text-orange-600 dark:text-orange-400",
    surfaceTint: "bg-orange-50/75",
    iconBg: "bg-orange-100/90 text-orange-700",
    borderHover: "hover:border-orange-300/90",
    badgeClass: "bg-orange-100/80 text-orange-700",
  },
  "home-and-kitchen": {
    slug: "home-and-kitchen",
    name: "Home & Kitchen",
    order: 5,
    icon: HomeIcon,
    imageUrl: "/images/categories/home-and-kitchen.jpg",
    imageAlt: "Ceramic cookware pot, stainless kettle, wooden utensils and stoneware mug",
    description: "Cookware, kitchen appliances and modern living essentials",
    accentText: "text-teal-600 dark:text-teal-400",
    surfaceTint: "bg-teal-50/75",
    iconBg: "bg-teal-100/90 text-teal-700",
    borderHover: "hover:border-teal-300/90",
    badgeClass: "bg-teal-100/80 text-teal-700",
  },
  "sports-and-fitness": {
    slug: "sports-and-fitness",
    name: "Sports & Fitness",
    order: 6,
    icon: Dumbbell,
    imageUrl: "/images/categories/sports-and-fitness.jpg",
    imageAlt: "Matte dumbbells, rolled yoga mat, insulated bottle and cricket ball",
    description: "Cricket, football, outdoor gear and fitness equipment",
    accentText: "text-violet-600 dark:text-violet-400",
    surfaceTint: "bg-violet-50/75",
    iconBg: "bg-violet-100/90 text-violet-700",
    borderHover: "hover:border-violet-300/90",
    badgeClass: "bg-violet-100/80 text-violet-700",
  },
  "beauty-and-personal-care": {
    slug: "beauty-and-personal-care",
    name: "Beauty & Personal Care",
    order: 7,
    icon: Sparkles,
    imageUrl: "/images/categories/beauty-and-personal-care.jpg",
    imageAlt: "Frosted serum dropper bottle, cream moisturizer jar and cotton towel",
    description: "Skincare, hair care and everyday personal essentials",
    accentText: "text-pink-600 dark:text-pink-400",
    surfaceTint: "bg-pink-50/75",
    iconBg: "bg-pink-100/90 text-pink-700",
    borderHover: "hover:border-pink-300/90",
    badgeClass: "bg-pink-100/80 text-pink-700",
  },
  grocery: {
    slug: "grocery",
    name: "Grocery",
    order: 8,
    icon: UtensilsCrossed,
    imageUrl: "/images/categories/grocery.jpg",
    imageAlt: "Glass pantry jars with grains, almonds, coffee beans, olive oil and berries",
    description: "Pantry staples, beverages and everyday snacks",
    accentText: "text-lime-700 dark:text-lime-400",
    surfaceTint: "bg-lime-50/75",
    iconBg: "bg-lime-100/90 text-lime-800",
    borderHover: "hover:border-lime-300/90",
    badgeClass: "bg-lime-100/80 text-lime-800",
  },
  "books-and-education": {
    slug: "books-and-education",
    name: "Books & Education",
    order: 9,
    icon: BookOpen,
    imageUrl: "/images/categories/books-and-education.jpg",
    imageAlt: "Hardcover books beside an open linen notebook, pen and reading glasses",
    description: "Fiction, programming, study guides and learning essentials",
    accentText: "text-emerald-700 dark:text-emerald-400",
    surfaceTint: "bg-emerald-50/75",
    iconBg: "bg-emerald-100/90 text-emerald-800",
    borderHover: "hover:border-emerald-300/90",
    badgeClass: "bg-emerald-100/80 text-emerald-800",
  },
};

export function normalizeDepartmentKey(cat: Pick<Category, "slug" | "name">): string {
  if (cat.slug && NINE_DEPARTMENTS[cat.slug.toLowerCase()]) {
    return cat.slug.toLowerCase();
  }
  const slugified = cat.name
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return slugified;
}

export function getDepartmentMeta(cat: Pick<Category, "slug" | "name">): DepartmentMeta | null {
  const key = normalizeDepartmentKey(cat);
  if (NINE_DEPARTMENTS[key]) return NINE_DEPARTMENTS[key];
  // Safe fallback aliases when legacy test fixtures pass unmigrated names
  if (key === "electronics" || key === "computers") {
    return NINE_DEPARTMENTS["electronics-and-computers"];
  }
  if (key === "clothing" || key === "fashion") {
    return NINE_DEPARTMENTS["clothing-and-fashion"];
  }
  if (key === "books") {
    return NINE_DEPARTMENTS["books-and-education"];
  }
  return null;
}

export function getCategoryIcon(cat: Pick<Category, "slug" | "name">): LucideIcon {
  return getDepartmentMeta(cat)?.icon ?? Store;
}

/**
 * Returns active top-level parent departments ordered canonically
 * (Electronics & Computers -> ... -> Books & Education), capped cleanly
 * to the 9 top-level departments when the canonical hierarchy is loaded.
 */
export function buildDepartmentTree(categories: Category[]): {
  departments: Category[];
  childrenByParent: Record<string, Category[]>;
} {
  const active = categories.filter((c) => c.is_active !== false);
  const topLevel: Category[] = [];
  const childrenByParent: Record<string, Category[]> = {};

  for (const cat of active) {
    if (!cat.parent_id) {
      topLevel.push(cat);
    } else {
      if (!childrenByParent[cat.parent_id]) {
        childrenByParent[cat.parent_id] = [];
      }
      childrenByParent[cat.parent_id].push(cat);
    }
  }

  // Deterministic canonical order for the 9 departments, alphabetical fallback
  topLevel.sort((a, b) => {
    const orderA = getDepartmentMeta(a)?.order ?? 99;
    const orderB = getDepartmentMeta(b)?.order ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });

  // Sort children alphabetically for clean predictability
  for (const parentId of Object.keys(childrenByParent)) {
    childrenByParent[parentId].sort((a, b) => a.name.localeCompare(b.name));
  }

  return { departments: topLevel, childrenByParent };
}
