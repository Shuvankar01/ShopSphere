import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  HelpCircle,
  ShoppingBag,
  Truck,
  RotateCcw,
  CreditCard,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  MessageSquarePlus,
  Info,
  Clock,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { PremiumSectionHeader } from "@/components/ui/premium";

export const Route = createFileRoute("/help")({
  component: HelpPage,
});

interface FaqItem {
  question: string;
  answer: string;
}

interface FaqCategory {
  id: string;
  title: string;
  icon: typeof ShoppingBag;
  description: string;
  items: FaqItem[];
}

const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: "ordering",
    title: "Ordering & Accounts",
    icon: ShoppingBag,
    description: "Placing orders, account management, and profile settings",
    items: [
      {
        question: "How do I place an order on ShopSphere?",
        answer:
          "Browse our product catalog, select desired options or variants, and click 'Add to Cart' or 'Buy Now'. Proceed to checkout, enter your delivery address, apply any discount coupons, and complete the simulated payment.",
      },
      {
        question: "Can I cancel an order after placing it?",
        answer:
          "Yes, orders can be cancelled directly from your 'My Orders' page as long as they are still in pending or confirmed status before shipment begins.",
      },
      {
        question: "How do I change my account information?",
        answer:
          "Navigate to your Profile settings from the top right user menu to update your name, email, or manage your saved delivery addresses.",
      },
    ],
  },
  {
    id: "shipping",
    title: "Shipping & Delivery",
    icon: Truck,
    description: "Delivery estimates, multi-seller fulfillments, and order tracking",
    items: [
      {
        question: "How does multi-seller shipping work?",
        answer:
          "ShopSphere is a multi-seller marketplace. If your order contains items from different sellers, each seller fulfills and ships their items independently. You can track each shipment package separately on your order details page.",
      },
      {
        question: "How do I track my order?",
        answer:
          "Visit 'My Orders' and click 'View Details' on any order. Once a seller dispatches your items, you will see real-time status updates and carrier tracking numbers entered by the seller.",
      },
      {
        question: "What are the standard delivery timelines?",
        answer:
          "Sellers typically prepare orders within 1-2 business days. Delivery times vary by location and shipping provider, typically taking 3-5 business days across standard domestic routes.",
      },
    ],
  },
  {
    id: "returns",
    title: "Returns & Replacements",
    icon: RotateCcw,
    description: "7-day return policy, pickup scheduling, and return conditions",
    items: [
      {
        question: "What is ShopSphere's return policy?",
        answer:
          "We offer a 7-day return window starting from the date of confirmed delivery for eligible items, strictly aligned with backend policy. Products must be in original condition with intact packaging and tags.",
      },
      {
        question: "How do I request a return or replacement?",
        answer:
          "Go to 'My Orders', find the delivered order, and click 'Request Return'. Select the specific items, specify the reason, and optionally upload supporting photos (PNG, JPEG, WebP).",
      },
      {
        question: "When will my return be picked up and processed?",
        answer:
          "Once the seller or administrator approves your return request, a courier pickup is scheduled. Once received and verified, the return is completed.",
      },
    ],
  },
  {
    id: "payments",
    title: "Simulated Payment & Refunds",
    icon: CreditCard,
    description: "Demo marketplace payment boundaries and refund tracking",
    items: [
      {
        question: "Is real payment processing used on this platform?",
        answer:
          "NO. ShopSphere operates as a demonstration marketplace. All payments, checkout transactions, and refunds are completely simulated. No real cards, bank accounts, or financial transactions are ever processed.",
      },
      {
        question: "How do refunds work on ShopSphere?",
        answer:
          "When a cancellation or approved return is finalized, our system creates an auditable demo refund record linked to your original order with an idempotent transaction identifier.",
      },
      {
        question: "Do you store credit card or banking credentials?",
        answer:
          "Never. We strictly prohibit collecting real payment credentials, CVVs, PINs, or banking passwords. All checkout methods are purely simulated for demonstration purposes.",
      },
    ],
  },
  {
    id: "trust",
    title: "Customer Trust & Reviews",
    icon: ShieldCheck,
    description: "Verified reviews, moderation policies, and seller responses",
    items: [
      {
        question: "Who is eligible to leave a product review?",
        answer:
          "To guarantee authenticity and prevent fake ratings, reviews can only be submitted by verified purchasers whose order for that product has been completed and delivered.",
      },
      {
        question: "Can sellers edit or delete customer reviews?",
        answer:
          "No. Sellers cannot alter customer reviews, ratings, or verified badges. Sellers may only post official responses to address feedback or answer customer inquiries.",
      },
      {
        question: "How are reviews moderated?",
        answer:
          "All submitted reviews and customer reports undergo strict administrative moderation to eliminate spam, inappropriate content, and policy violations.",
      },
    ],
  },
];

function HelpPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>("ordering");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const activeCategory = FAQ_CATEGORIES.find((c) => c.id === selectedCategory) || FAQ_CATEGORIES[0];

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <div className="rounded-2xl border border-border/60 bg-gradient-to-b from-primary/5 via-card to-card p-8 sm:p-12 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4">
            <HelpCircle className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl text-foreground">
            Help & Customer Support
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm sm:text-base text-muted-foreground">
            Browse our comprehensive knowledge base, review marketplace policies, or open a direct
            support ticket with our administrative team.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to="/support/tickets">
              <Button size="lg" className="gap-2 shadow-sm">
                <MessageSquarePlus className="h-4 w-4" />
                Submit Support Ticket
              </Button>
            </Link>
          </div>
        </div>

        {/* Demo Notice Banner */}
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <span className="font-semibold">Demo Marketplace Environment:</span> All orders,
            payments, shipment events, and refunds are completely simulated. Support tickets are
            handled directly within this application without external communications vendors.
          </div>
        </div>

        {/* Category Selector Tabs */}
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {FAQ_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = cat.id === selectedCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setOpenFaqIndex(0);
                }}
                className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all ${
                  isSelected
                    ? "border-primary bg-primary/10 text-primary font-semibold shadow-sm"
                    : "border-border/60 bg-card text-muted-foreground hover:border-border hover:bg-muted/40"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${isSelected ? "text-primary" : "text-muted-foreground"}`}
                />
                <span className="text-xs sm:text-sm">{cat.title}</span>
              </button>
            );
          })}
        </div>

        {/* FAQ Accordion */}
        <div className="mt-10 rounded-2xl border border-border/60 bg-card p-6 sm:p-8">
          <div className="border-b border-border/60 pb-4">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {activeCategory.title}
            </h2>
            <p className="text-xs text-muted-foreground mt-1">{activeCategory.description}</p>
          </div>

          <div className="mt-6 divide-y divide-border/60">
            {activeCategory.items.map((item, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={index} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="flex w-full items-center justify-between text-left font-medium text-foreground hover:text-primary transition-colors text-sm sm:text-base"
                  >
                    <span>{item.question}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="mt-3 text-xs sm:text-sm leading-relaxed text-muted-foreground">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Contact & Hours Info Section */}
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-border/60 bg-card p-6">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" /> Support Working Hours
            </h3>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              Our marketplace support team is active Monday through Friday, 9:00 AM – 6:00 PM
              (Configurable marketplace hours). Support tickets submitted outside business hours are
              reviewed the following morning.
            </p>
            <div className="mt-4 border-t border-border/40 pt-3 text-xs text-muted-foreground">
              Average response time:{" "}
              <span className="font-medium text-foreground">&lt; 4 hours</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-card p-6">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-primary" /> Direct Ticket Support
            </h3>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              Need personalized assistance with an order, return, or account inquiry? Create a
              private support ticket to communicate securely with customer service.
            </p>
            <div className="mt-4 border-t border-border/40 pt-3">
              <Link
                to="/support/tickets"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Go to Support Tickets <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
        {/* Privacy Policy anchor section */}
        <section
          id="privacy"
          className="mt-10 scroll-mt-24 rounded-2xl border border-border/60 bg-card p-6 sm:p-8"
        >
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span>Privacy Policy</span>
          </h2>
          <p className="mt-3 text-xs sm:text-sm leading-relaxed text-muted-foreground">
            ShopSphere stores only the account, address, order, and seller verification information
            required to operate this marketplace. Personal phone numbers, customer orders, delivery
            addresses, tax identifiers (PAN/GSTIN), and uploaded seller KYC documents are strictly
            restricted to the owning user and authorized administrators — they are never exposed in
            public catalog or product APIs.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            This environment operates in demonstration mode for payments and order fulfillment; no
            real credit card or banking credentials are collected or stored.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
