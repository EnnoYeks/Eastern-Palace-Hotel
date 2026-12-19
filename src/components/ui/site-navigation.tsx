import Link from "next/link";

const navigation = [
  { label: "About", href: "/about" },
  { label: "Accommodation", href: "/accommodation" },
  { label: "Facilities", href: "/facilities" },
  { label: "Restaurant", href: "/restaurant" },
  { label: "Events", href: "/events" },
  { label: "Gallery", href: "/gallery" },
] as const;

const mobileNavigation = [
  { label: "Home", href: "/" },
  ...navigation,
  { label: "Contact", href: "/contact" },
] as const;

export function SiteNavigation() {
  return (
    <header className="site-header mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Link
        href="/"
        aria-label="Eastern Palace Hotel home"
        className="flex shrink-0 items-center gap-3"
      >
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center border border-[var(--accent)]/50 text-sm font-semibold text-[var(--accent)]"
        >
          EP
        </span>
        <span className="text-xs font-semibold tracking-[.13em] sm:text-sm sm:tracking-[.16em]">
          EASTERN PALACE
        </span>
      </Link>

      <nav
        aria-label="Main navigation"
        className="hidden items-center gap-5 text-xs text-[var(--muted)] lg:flex xl:gap-7"
      >
        {navigation.map((item) => (
          <Link
            className="whitespace-nowrap transition-colors hover:text-white"
            href={item.href}
            key={item.href}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <Link
        className="site-header-cta hidden min-h-11 items-center border border-[var(--accent)]/60 px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[#101416] sm:inline-flex"
        href="/contact"
      >
        CONTACT
      </Link>

      <details className="site-mobile-menu relative lg:hidden">
        <summary
          aria-label="Open site navigation"
          className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center border border-[var(--line-strong)] text-xl text-[var(--foreground)] focus-visible:outline-none"
        >
          <span aria-hidden="true">☰</span>
        </summary>
        <nav
          aria-label="Mobile navigation"
          className="site-mobile-menu-panel absolute right-0 top-14 z-20 grid max-h-[min(70vh,32rem)] min-w-56 gap-1 overflow-y-auto border border-[var(--line-strong)] bg-[var(--surface-raised)] p-2 shadow-xl"
        >
          {mobileNavigation.map((item) => (
            <Link
              className="flex min-h-11 items-center px-4 py-3 text-sm text-[var(--foreground)] transition-colors hover:bg-white/5"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </details>
    </header>
  );
}
