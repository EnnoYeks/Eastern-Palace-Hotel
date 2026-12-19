import Link from "next/link";

const links = [
  ["About", "#about"],
  ["Accommodation", "#accommodation"],
  ["Enquiries", "#enquiries"],
] as const;

export default function HomePage() {
  return (
    <main className="page-shell">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <Link
          href="/"
          aria-label="Eastern Palace Hotel home"
          className="flex items-center gap-3"
        >
          <span className="grid size-10 place-items-center border border-[var(--accent)]/50 text-sm font-semibold text-[var(--accent)]">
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
          {links.map(([label, href]) => (
            <a className="transition hover:text-white" href={href} key={label}>
              {label}
            </a>
          ))}
        </nav>
        <a
          href="#enquiries"
          className="border border-[var(--accent)]/60 px-4 py-2.5 text-xs font-semibold tracking-wider text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-[#101416]"
        >
          MAKE AN ENQUIRY
        </a>
      </header>

      <section className="mx-auto grid min-h-[72vh] max-w-7xl items-center gap-12 px-5 pb-20 pt-16 sm:px-8 lg:grid-cols-[1.1fr_.9fr] lg:py-24">
        <div className="max-w-2xl">
          <p className="eyebrow mb-6">BUDUDA · UGANDA</p>
          <h1 className="text-5xl font-light leading-[1.08] tracking-[-.045em] sm:text-7xl">
            A place to <span className="text-[var(--accent)]">arrive.</span>
            <br />A place to belong.
          </h1>
          <p className="mt-7 max-w-lg text-base leading-8 text-[var(--muted)] sm:text-lg">
            Welcome to the digital home of Eastern Palace Hotel. We are
            preparing a better way to discover the hotel and send enquiries.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <a
              href="#enquiries"
              className="bg-[var(--accent)] px-6 py-4 text-xs font-bold tracking-[.14em] text-[#101416] transition hover:brightness-110"
            >
              SEND AN ENQUIRY ↗
            </a>
            <a
              href="#about"
              className="surface px-6 py-4 text-xs font-semibold tracking-[.14em] text-white"
            >
              DISCOVER MORE
            </a>
          </div>
        </div>

        <div className="surface relative flex min-h-[360px] items-end overflow-hidden p-7 sm:min-h-[480px] sm:p-10">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_25%,rgba(200,168,121,.22),transparent_45%),linear-gradient(145deg,rgba(255,255,255,.04),transparent_65%)]" />
          <div className="relative max-w-sm">
            <p className="eyebrow mb-3">EASTERN PALACE HOTEL</p>
            <p className="text-2xl font-light leading-snug text-white sm:text-3xl">
              A warm welcome, with the details coming straight from the people
              who know the hotel best.
            </p>
            <p className="mt-5 text-xs leading-6 text-[var(--muted)]">
              Hotel photography and verified property information will be added
              after management approval.
            </p>
          </div>
          <span
            aria-hidden="true"
            className="absolute right-7 top-7 size-16 rounded-full border border-[var(--accent)]/30 sm:right-10 sm:top-10 sm:size-24"
          />
        </div>
      </section>

      <section
        id="about"
        className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-16 sm:px-8 sm:py-20"
      >
        <p className="eyebrow mb-4">A NOTE FROM THE TEAM</p>
        <h2 className="max-w-2xl text-3xl font-light leading-snug sm:text-4xl">
          Built around clear information and a thoughtful guest experience.
        </h2>
        <p className="mt-5 max-w-2xl leading-8 text-[var(--muted)]">
          This website is under development. Accommodation details, facilities,
          menus, policies, rates and contact information will be published only
          after they have been confirmed by hotel management.
        </p>
      </section>

      <section
        id="accommodation"
        className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 sm:pb-20"
      >
        <div className="surface p-7 sm:p-10">
          <p className="eyebrow mb-3">ACCOMMODATION</p>
          <h2 className="text-2xl font-light sm:text-3xl">
            Room information is being prepared.
          </h2>
          <p className="mt-3 max-w-xl leading-7 text-[var(--muted)]">
            Room categories, availability, rates and amenities will appear here
            once verified. No booking is being accepted through this prototype.
          </p>
        </div>
      </section>

      <section id="enquiries" className="mx-auto max-w-7xl px-5 pb-24 sm:px-8">
        <div className="flex flex-col justify-between gap-6 border-t border-[var(--line)] pt-10 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-3">GUEST ENQUIRIES</p>
            <h2 className="text-3xl font-light">We’re getting things ready.</h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-[var(--muted)]">
              The enquiry form and official contact channels will be enabled
              after the hotel confirms its preferred contact details.
            </p>
          </div>
          <span className="surface inline-flex w-fit px-4 py-3 text-xs tracking-wider text-[var(--accent)]">
            PROTOTYPE · NOT OPEN FOR BOOKINGS
          </span>
        </div>
      </section>

      <footer className="border-t border-[var(--line)] px-5 py-7 text-center text-xs text-[var(--muted)]">
        © {new Date().getFullYear()} Eastern Palace Hotel. Official details
        pending management verification.
      </footer>
    </main>
  );
}
