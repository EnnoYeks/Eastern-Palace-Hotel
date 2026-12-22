import Link from "next/link";
import { GlassIconNav } from "./glass-icon-nav";

export function SiteNavigation() {
  return (
    <>
      <header className="site-header border-b border-[var(--line)] bg-[var(--background)]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6 px-5 py-4 sm:px-8">
          <Link
            href="/"
            aria-label="Eastern Palace Hotel home"
            className="font-display shrink-0 whitespace-nowrap text-2xl font-medium tracking-[0.02em] text-[var(--foreground)] transition-colors hover:text-[var(--accent-strong)]"
          >
            Eastern Palace
          </Link>

          <Link
            className="site-header-cta btn-tactile inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2 text-xs font-semibold tracking-[0.12em] text-[#101416] uppercase hover:bg-[var(--accent-strong)]"
            href="/contact"
          >
            CONTACT
          </Link>
        </div>
      </header>
      <GlassIconNav />
    </>
  );
}
