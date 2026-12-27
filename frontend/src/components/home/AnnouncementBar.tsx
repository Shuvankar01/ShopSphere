import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

const ANNOUNCEMENTS = [
  {
    text: "Curated Selections: Explore products across departments",
    linkText: "Explore catalog",
    href: "/products",
  },
  {
    text: "Buyer Protection: 7-day return policy from delivery on eligible items",
    linkText: "Learn more",
    href: "/help",
  },
];

export function AnnouncementBar() {
  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % ANNOUNCEMENTS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const current = ANNOUNCEMENTS[index];

  return (
    <aside
      aria-label="Announcement"
      className="w-full bg-primary text-primary-foreground py-2 px-4 text-xs font-medium text-center transition-colors"
    >
      <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span>{current.text}</span>
        {current.href.startsWith("/") ? (
          <Link
            to={current.href as never}
            className="underline underline-offset-2 hover:opacity-85 inline-flex items-center gap-1 whitespace-nowrap font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded"
          >
            {current.linkText} <ArrowRight className="h-3 w-3 inline" aria-hidden="true" />
          </Link>
        ) : (
          <a
            href={current.href}
            className="underline underline-offset-2 hover:opacity-85 inline-flex items-center gap-1 whitespace-nowrap font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded"
          >
            {current.linkText} <ArrowRight className="h-3 w-3 inline" aria-hidden="true" />
          </a>
        )}
      </div>
    </aside>
  );
}
