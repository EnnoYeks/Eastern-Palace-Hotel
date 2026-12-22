import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNavigation, StatusNotice } from "@/components/ui";

type PublicPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
};

export function PublicPage({
  eyebrow,
  title,
  description,
  children,
}: PublicPageProps) {
  return (
    <div className="page-shell min-h-screen">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <SiteNavigation />
      <main id="main-content">
        <header className="mx-auto max-w-7xl px-5 pb-10 pt-12 sm:px-8 sm:pb-12 sm:pt-16">
          <p className="animate-enter text-xs font-medium tracking-[0.2em] text-[var(--accent)] uppercase">
            {eyebrow}
          </p>
          <h1 className="font-display animate-enter-1 mt-4 max-w-4xl text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-[var(--foreground)] sm:text-6xl">
            {title}
          </h1>
          <p className="animate-enter-2 mt-5 max-w-2xl text-base leading-7 text-[var(--muted)] sm:text-[1.05rem]">
            {description}
          </p>
        </header>
        <div className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
          {children}
          <StatusNotice
            title="Website in development"
            tone="warning"
            className="mt-12 max-w-none"
          >
            This is a development preview with illustrative visual cards. Only
            features explicitly shown as available can be used. An accommodation
            request is not a booking until hotel staff confirm it.
          </StatusNotice>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--line)] pb-24">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>
          © {new Date().getFullYear()} Eastern Palace Hotel · Bududa, Uganda
        </p>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-6 gap-y-2"
        >
          <Link className="hover:text-white" href="/about">
            About
          </Link>
          <Link className="hover:text-white" href="/privacy">
            Privacy
          </Link>
          <Link className="hover:text-white" href="/status">
            Guest request status
          </Link>
          <Link className="hover:text-white" href="/admin">
            Staff portal
          </Link>
        </nav>
      </div>
    </footer>
  );
}
