"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BedDouble,
  CalendarDays,
  ClipboardCheck,
  Compass,
  Home,
  Images,
  Phone,
  Trees,
  UtensilsCrossed,
} from "lucide-react";

const dockItems = [
  { label: "Home", href: "/", icon: Home },
  { label: "Rooms", href: "/accommodation", icon: BedDouble },
  { label: "Dining", href: "/restaurant", icon: UtensilsCrossed },
  { label: "Lounge", href: "/facilities", icon: Trees },
  { label: "Events", href: "/events", icon: CalendarDays },
  { label: "Gallery", href: "/gallery", icon: Images },
  { label: "About", href: "/about", icon: Compass },
  { label: "Contact", href: "/contact", icon: Phone },
  { label: "Status", href: "/status", icon: ClipboardCheck },
] as const;

export function GlassIconNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState<{ href: string; from: string } | null>(
    null,
  );
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  useEffect(() => {
    // Warm primary routes quickly in the background for snappy switching.
    const timer = window.setTimeout(() => {
      for (const item of dockItems) {
        if (item.href !== pathname) {
          router.prefetch(item.href);
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [pathname, router]);

  const activePendingHref =
    pending && pending.from === pathname && pending.href !== pathname
      ? pending.href
      : null;
  const activeHref = activePendingHref ?? pathname;

  useEffect(() => {
    const matched = dockItems.find((item) =>
      item.href === "/" ? activeHref === "/" : activeHref?.startsWith(item.href),
    );
    if (matched) {
      itemRefs.current[matched.href]?.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [activeHref]);

  const isNavigating = activePendingHref !== null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:bottom-4 sm:px-6">
      <nav
        aria-label="Quick icon navigation"
        className="glass-dock no-scrollbar pointer-events-auto relative flex max-w-full items-center gap-1 overflow-x-auto scroll-px-3 rounded-2xl p-1.5 snap-x snap-mandatory"
      >
        {isNavigating ? (
          <span
            aria-hidden="true"
            className="dock-progress pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-full"
          />
        ) : null}

        {dockItems.map((item) => {
          const isCurrent =
            item.href === "/"
              ? pathname === "/"
              : pathname?.startsWith(item.href);
          const isActive =
            item.href === "/"
              ? activeHref === "/"
              : activeHref?.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              ref={(el) => {
                itemRefs.current[item.href] = el;
              }}
              href={item.href}
              prefetch={true}
              aria-current={isCurrent ? "page" : undefined}
              onPointerEnter={() => router.prefetch(item.href)}
              onTouchStart={() => router.prefetch(item.href)}
              onClick={() => {
                if (!isCurrent) setPending({ href: item.href, from: pathname });
              }}
              className={`btn-tactile flex shrink-0 snap-center flex-col items-center justify-center gap-1 rounded-xl px-3.5 py-2 text-[0.68rem] font-medium tracking-wide sm:min-w-[4.25rem] sm:px-3 ${
                isActive
                  ? "border border-[var(--accent)]/40 bg-[var(--accent)]/18 text-[var(--accent-strong)]"
                  : "border border-transparent text-[var(--muted)] hover:bg-white/[0.06] hover:text-[var(--foreground)]"
              }`}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              <span className="whitespace-nowrap leading-none">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
