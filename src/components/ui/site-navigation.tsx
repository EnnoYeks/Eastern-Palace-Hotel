import Link from "next/link";

const navigation = [
  { label: "About", href: "#about" },
  { label: "Accommodation", href: "#accommodation" },
  { label: "Enquiries", href: "#enquiries" },
] as const;

export function SiteNavigation() {
  return (
    <header className="site-header mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
      <Link
        href="/"
        aria-label="Eastern Palace Hotel home"
        className="flex items-center gap-3"
      >
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center border border-[var(--accent)]/50 text-sm font-semibold text-[var(--accent)]"
        >
          EP
        </span>
        <span className="text-sm font-semibold tracking-[.16em]">
          EASTERN PALACE
        </span>
      </Link>

      <nav
        aria-label="Main navigation"
        className="hidden items-center gap-8 text-sm text-[var(--muted)] md:flex"
      >
        {navigation.map((item) => (
          <a
            className="transition-colors hover:text-white"
            href={item.href}
            key={item.href}
          >
            {item.label}
          </a>
        ))}
      </nav>

      <a
        className="site-header-cta hidden border border-[var(--accent)]/60 px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[#101416] sm:inline-flex"
        href="#enquiries"
      >
        MAKE AN ENQUIRY
      </a>

      <details className="site-mobile-menu relative md:hidden">
        <summary
          aria-label="Open site navigation"
          className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center border border-[var(--line-strong)] text-xl text-[var(--foreground)] focus-visible:outline-none"
        >
          <span aria-hidden="true">☰</span>
        </summary>
        <nav
          aria-label="Mobile navigation"
          className="site-mobile-menu-panel absolute right-0 top-14 z-20 grid min-w-52 gap-1 border border-[var(--line-strong)] bg-[var(--surface-raised)] p-2 shadow-xl"
        >
          {navigation.map((item) => (
            <a
              className="px-4 py-3 text-sm text-[var(--foreground)] transition-colors hover:bg-white/5"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </a>
          ))}
          <a
            className="mt-1 border-t border-[var(--line)] px-4 py-3 text-xs font-semibold tracking-wider text-[var(--accent)]"
            href="#enquiries"
          >
            MAKE AN ENQUIRY
          </a>
        </nav>
      </details>
    </header>
  );
}
