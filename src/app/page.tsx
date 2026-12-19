import Link from "next/link";
import { SiteNavigation, StatusNotice } from "@/components/ui";

const destinations = [
  {
    number: "01",
    title: "Accommodation",
    description:
      "Room categories, rates and guest policies will be published after verification.",
    href: "/accommodation",
    label: "Explore accommodation",
  },
  {
    number: "02",
    title: "Restaurant",
    description:
      "Confirmed menus, dining information and enquiry arrangements will appear here.",
    href: "/restaurant",
    label: "Dining information",
  },
  {
    number: "03",
    title: "Facilities",
    description:
      "A factual guide to available facilities and services, once approved.",
    href: "/facilities",
    label: "View facilities",
  },
  {
    number: "04",
    title: "Events",
    description:
      "Event spaces and planning information are awaiting management confirmation.",
    href: "/events",
    label: "Explore events",
  },
];

export default function HomePage() {
  return (
    <main className="page-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <SiteNavigation />

      <div id="main-content">
        <section className="mx-auto grid min-h-[68vh] max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.12fr_.88fr] lg:py-24">
          <div className="max-w-2xl">
            <p className="eyebrow mb-6">BUDUDA · UGANDA</p>
            <h1 className="text-5xl font-light leading-[1.08] tracking-[-.045em] sm:text-7xl">
              A place to <span className="text-[var(--accent)]">arrive.</span>
              <br />A place to belong.
            </h1>
            <p className="mt-7 max-w-lg text-base leading-8 text-[var(--muted)] sm:text-lg">
              Welcome to the digital home of Eastern Palace Hotel. Explore the
              information currently being prepared and check back as verified
              details are added.
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/about"
                className="inline-flex min-h-12 items-center bg-[var(--accent)] px-6 py-4 text-xs font-bold tracking-[.14em] text-[#101416] transition-colors hover:brightness-110"
              >
                ABOUT THE HOTEL ↗
              </Link>
              <Link
                href="/contact"
                className="surface inline-flex min-h-12 items-center px-6 py-4 text-xs font-semibold tracking-[.14em] text-white"
              >
                CONTACT INFORMATION
              </Link>
            </div>
          </div>

          <div className="surface relative flex min-h-[340px] items-end overflow-hidden p-7 sm:min-h-[460px] sm:p-10">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_25%,rgba(200,168,121,.22),transparent_45%),linear-gradient(145deg,rgba(255,255,255,.04),transparent_65%)]"
            />
            <div className="relative max-w-sm">
              <p className="eyebrow mb-3">EASTERN PALACE HOTEL</p>
              <p className="text-2xl font-light leading-snug text-white sm:text-3xl">
                A considered introduction, built on information you can trust.
              </p>
              <p className="mt-5 text-xs leading-6 text-[var(--muted)]">
                Approved hotel photography and property details will be added
                after management review.
              </p>
            </div>
            <span
              aria-hidden="true"
              className="absolute right-7 top-7 size-16 rounded-full border border-[var(--accent)]/30 sm:right-10 sm:top-10 sm:size-24"
            />
          </div>
        </section>

        <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-16 sm:px-8 sm:py-20">
          <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow mb-4">EXPLORE</p>
              <h2 className="max-w-2xl text-3xl font-light leading-snug sm:text-4xl">
                Start with the information you came for.
              </h2>
            </div>
            <Link
              href="/gallery"
              className="w-fit border-b border-[var(--accent)]/60 pb-1 text-sm text-[var(--accent-strong)] hover:text-white"
            >
              View gallery information ↗
            </Link>
          </div>

          <div className="grid gap-x-10 md:grid-cols-2">
            {destinations.map((item) => (
              <article
                key={item.href}
                className="border-t border-[var(--line)] py-7 sm:py-9"
              >
                <p className="eyebrow mb-3">{item.number}</p>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-md">
                    <h3 className="text-2xl font-light">{item.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-[var(--muted)]">
                      {item.description}
                    </p>
                  </div>
                  <Link
                    className="w-fit shrink-0 border-b border-[var(--line-strong)] pb-1 text-xs font-semibold tracking-wide text-[var(--accent-strong)] hover:border-[var(--accent)]"
                    href={item.href}
                  >
                    {item.label} ↗
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-14 sm:px-8 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="eyebrow mb-3">GUEST INFORMATION</p>
              <h2 className="text-3xl font-light">Accuracy comes first.</h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--muted)]">
                Room details, facilities, menus, policies, official contacts and
                photographs will be published only after they have been
                confirmed by hotel management.
              </p>
            </div>
            <StatusNotice title="Development prototype" tone="warning">
              Not open for bookings. No accommodation, dining or event enquiries
              are being accepted through this prototype.
            </StatusNotice>
          </div>
        </section>
      </div>

      <footer className="border-t border-[var(--line)] px-5 py-7 text-center text-xs text-[var(--muted)] sm:px-8">
        © {new Date().getFullYear()} Eastern Palace Hotel. Official details
        pending management verification.
        <span className="mx-2">·</span>
        <Link href="/privacy" className="hover:text-white">
          Privacy information
        </Link>
        <span className="mx-2">·</span>
        <Link href="/status" className="hover:text-white">
          Website status
        </Link>
      </footer>
    </main>
  );
}
