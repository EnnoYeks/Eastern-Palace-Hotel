import Link from "next/link";
import {
  BedDouble,
  CalendarCheck2,
  CalendarDays,
  ClipboardCheck,
  Compass,
  Phone,
  Trees,
  UtensilsCrossed,
} from "lucide-react";
import { SiteNavigation, StatusNotice } from "@/components/ui";
import { InfoCard, MediaCard } from "@/components/public/media-card";
import {
  experienceCards,
  heroImage,
  roomCards,
} from "@/lib/hotel-showcase";

const quickCards = [
  {
    label: "Accommodation",
    value: "2 suite previews",
    detail: "Explore categories and request dates",
    href: "/accommodation",
    thumbnail: "/images/suite-deluxe.jpg",
    thumbnailAlt: "Deluxe suite thumbnail",
    icon: BedDouble,
  },
  {
    label: "Dining",
    value: "The Restaurant",
    detail: "Atmosphere and dining enquiries",
    href: "/restaurant",
    thumbnail: "/images/restaurant-dining.jpg",
    thumbnailAlt: "Restaurant dining room thumbnail",
    icon: UtensilsCrossed,
  },
  {
    label: "Events",
    value: "Garden Pavilion",
    detail: "Meetings and private occasions",
    href: "/events",
    thumbnail: "/images/events-hall.jpg",
    thumbnailAlt: "Event pavilion thumbnail",
    icon: CalendarDays,
  },
  {
    label: "Guests",
    value: "Request status",
    detail: "Track an existing stay request",
    href: "/status",
    icon: ClipboardCheck,
  },
];

const experienceIcons: Record<string, typeof UtensilsCrossed> = {
  restaurant: UtensilsCrossed,
  facilities: Trees,
  events: CalendarDays,
};

export default function HomePage() {
  return (
    <main className="page-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <SiteNavigation />

      <div id="main-content">
        <section className="mx-auto grid max-w-7xl items-stretch gap-8 px-5 pb-8 pt-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-12 lg:pb-10 lg:pt-14">
          <div className="flex flex-col justify-center py-2">
            <p className="animate-enter text-xs font-medium tracking-[0.2em] text-[var(--accent)] uppercase">
              Bududa · Uganda
            </p>
            <h1 className="font-display animate-enter-1 mt-5 text-5xl font-medium leading-[1.04] tracking-[-0.02em] text-[var(--foreground)] sm:text-6xl lg:text-[4.25rem]">
              A calm highland stay, thoughtfully hosted.
            </h1>
            <p className="animate-enter-2 mt-6 max-w-lg text-base leading-7 text-[var(--muted)] sm:text-[1.05rem]">
              Discover Eastern Palace Hotel in the foothills of Bududa. Browse
              rooms, dining, facilities, and event spaces, and submit a stay
              request for our team to review.
            </p>
            <div className="animate-enter-2 mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/accommodation"
                className="btn-tactile inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-6 py-3 text-xs font-semibold tracking-[0.12em] text-[#101416] uppercase hover:bg-[var(--accent-strong)]"
              >
                <BedDouble className="size-4" strokeWidth={1.8} />
                <span>Explore rooms</span>
              </Link>
              <Link
                href="/gallery"
                className="btn-tactile inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-6 py-3 text-xs font-semibold tracking-[0.12em] text-[var(--foreground)] uppercase hover:border-[var(--accent)]/60"
              >
                View gallery
              </Link>
            </div>
          </div>

          <div className="animate-enter relative min-h-[20rem] overflow-hidden rounded-2xl border border-[var(--line)] bg-[linear-gradient(145deg,#20292b,#141a1c)] sm:min-h-[26rem] lg:min-h-[30rem]">
            <img
              src={heroImage.src}
              alt={heroImage.alt}
              referrerPolicy="no-referrer"
              className="animate-hero-media h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101416]/80 via-[#101416]/20 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <p className="text-xs tracking-[0.16em] text-[var(--accent-strong)] uppercase">
                Eastern Palace Hotel
              </p>
              <p className="font-display mt-1.5 max-w-md text-2xl font-medium leading-snug text-white sm:text-3xl">
                Warm timber, mountain air, and unhurried hospitality.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-label="Quick navigation cards"
          className="mx-auto max-w-7xl px-5 pb-16 sm:px-8"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quickCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  className="card-motion group flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]/45 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    {card.thumbnail ? (
                      <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-white/10">
                        <img
                          src={card.thumbnail}
                          alt={card.thumbnailAlt ?? ""}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                        />
                      </div>
                    ) : (
                      <div className="grid size-11 shrink-0 place-items-center rounded-lg border border-[var(--accent)]/25 bg-[var(--accent)]/10 text-[var(--accent-strong)]">
                        <Icon className="size-5" strokeWidth={1.7} />
                      </div>
                    )}
                    <span
                      aria-hidden="true"
                      className="text-xs text-[var(--accent)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </div>
                  <div className="mt-3.5">
                    <span className="flex items-center gap-1.5 text-xs tracking-wide text-[var(--muted)]">
                      <Icon
                        className="size-3.5 text-[var(--accent)]"
                        strokeWidth={1.75}
                      />
                      <span>{card.label}</span>
                    </span>
                    <p className="font-display mt-1 text-2xl font-medium text-[var(--foreground)] tabular-nums">
                      {card.value}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">
                      {card.detail}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-16 sm:px-8 sm:py-20">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] text-[var(--accent)] uppercase">
                Stay with us
              </p>
              <h2 className="font-display mt-2.5 text-4xl font-medium leading-tight text-[var(--foreground)] sm:text-5xl">
                Rooms & suites
              </h2>
            </div>
            <Link
              href="/accommodation"
              className="w-fit whitespace-nowrap border-b border-[var(--accent)]/60 pb-1 text-sm text-[var(--accent-strong)] transition-colors hover:text-white"
            >
              Go to accommodation →
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {roomCards.map((room) => (
              <MediaCard
                key={room.id}
                image={room.image}
                imageAlt={room.imageAlt}
                meta={room.meta}
                title={room.title}
                description={room.description}
                href={room.href}
                actionLabel={room.actionLabel}
                icon={<BedDouble className="size-4" strokeWidth={1.75} />}
              />
            ))}
            <InfoCard
              meta="Direct request"
              title="Plan your stay in three steps"
              href="/accommodation"
              actionLabel="Open request form"
              icon={<CalendarCheck2 className="size-5" strokeWidth={1.7} />}
              className="justify-between bg-[linear-gradient(155deg,#20292b,#192022)]"
            >
              <ol className="mt-2 space-y-4 text-sm">
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
                    01
                  </span>
                  <span>
                    Choose your preferred check-in dates and room category.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
                    02
                  </span>
                  <span>
                    Our team checks availability and follows up directly.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
                    03
                  </span>
                  <span>
                    Track updates privately from your request status link.
                  </span>
                </li>
              </ol>
            </InfoCard>
          </div>
        </section>

        <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-16 sm:px-8 sm:py-20">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium tracking-[0.2em] text-[var(--accent)] uppercase">
                Spaces & hospitality
              </p>
              <h2 className="font-display mt-2.5 text-4xl font-medium leading-tight text-[var(--foreground)] sm:text-5xl">
                Explore the hotel
              </h2>
            </div>
            <Link
              href="/gallery"
              className="w-fit whitespace-nowrap border-b border-[var(--accent)]/60 pb-1 text-sm text-[var(--accent-strong)] transition-colors hover:text-white"
            >
              Browse full gallery →
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {experienceCards.map((item) => {
              const Icon = experienceIcons[item.id] ?? Compass;
              return (
                <MediaCard
                  key={item.id}
                  image={item.image}
                  imageAlt={item.imageAlt}
                  meta={item.meta}
                  title={item.title}
                  description={item.description}
                  href={item.href}
                  actionLabel={item.actionLabel}
                  icon={<Icon className="size-4" strokeWidth={1.75} />}
                />
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-5 py-16 sm:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            <InfoCard
              meta="Hotel overview"
              title="About Eastern Palace"
              href="/about"
              actionLabel="Read our story"
              thumbnail="/images/hotel-hero.jpg"
              thumbnailAlt="Eastern Palace exterior preview"
            >
              Our story, team, and confirmed location details in Bududa,
              presented clearly once approved by management.
            </InfoCard>
            <InfoCard
              meta="Direct channels"
              title="Contact & directions"
              href="/contact"
              actionLabel="View contact page"
              icon={<Phone className="size-5" strokeWidth={1.7} />}
            >
              Official phone, email, WhatsApp, and directions will be published
              here once confirmed by the hotel.
            </InfoCard>
            <InfoCard
              meta="Guest tools"
              title="Check request status"
              href="/status"
              actionLabel="Open status lookup"
              icon={<ClipboardCheck className="size-5" strokeWidth={1.7} />}
            >
              Already submitted a stay request? Open your private status link to
              review the latest update from reception.
            </InfoCard>
          </div>

          <div className="mt-8">
            <StatusNotice
              title="Development prototype"
              tone="warning"
              className="max-w-none"
            >
              Not open for bookings. Illustrative preview imagery and card
              layouts are shown while official photography, rates, and hotel
              policies await management confirmation.
            </StatusNotice>
          </div>
        </section>
      </div>

      <footer className="border-t border-[var(--line)] px-5 pb-24 pt-8 text-xs text-[var(--muted)] sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Eastern Palace Hotel · Bududa, Uganda
          </p>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-6 gap-y-2"
          >
            <Link href="/about" className="hover:text-white">
              About
            </Link>
            <Link href="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/status" className="hover:text-white">
              Guest request status
            </Link>
            <Link href="/admin" className="hover:text-white">
              Staff portal
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
