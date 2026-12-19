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
        <header className="mx-auto max-w-7xl px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-20">
          <p className="eyebrow mb-5">{eyebrow}</p>
          <h1 className="max-w-4xl text-4xl font-light leading-[1.12] tracking-[-.04em] sm:text-6xl">
            {title}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-[var(--muted)] sm:text-lg">
            {description}
          </p>
        </header>
        <div className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
          <StatusNotice
            title="Website in development"
            tone="warning"
            className="mb-10 max-w-none"
          >
            This page is a development preview. Hotel details will be published
            only after management verification. This website is not accepting
            bookings or service reservations.
          </StatusNotice>
          {children}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>
          © {new Date().getFullYear()} Eastern Palace Hotel. Official details
          pending management verification.
        </p>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-5 gap-y-2"
        >
          <Link className="hover:text-white" href="/about">
            About
          </Link>
          <Link className="hover:text-white" href="/privacy">
            Privacy
          </Link>
          <Link className="hover:text-white" href="/status">
            Website status
          </Link>
        </nav>
      </div>
    </footer>
  );
}
