import type { Metadata } from "next";
import { BedDouble, CalendarCheck2, ShieldCheck } from "lucide-react";
import { GuestReservationForm } from "@/components/reservations/guest-reservation-form";
import { InfoCard, MediaCard } from "@/components/public/media-card";
import { PublicPage } from "@/components/public/public-page";
import { roomCards } from "@/lib/hotel-showcase";

export const metadata: Metadata = {
  title: "Accommodation",
  description:
    "Explore accommodation information and submit a request for the hotel team to review. A request is not a booking confirmation.",
  robots: { index: false, follow: false },
};

export default function AccommodationPage() {
  return (
    <PublicPage
      eyebrow="Stay"
      title="Make space for a stay worth remembering."
      description="Preview our illustrative suite categories below and share your preferred dates. No room is reserved until the hotel team confirms it."
    >
      <div className="mb-12 grid gap-6 md:grid-cols-2">
        {roomCards.map((room) => (
          <MediaCard
            key={room.id}
            image={room.image}
            imageAlt={room.imageAlt}
            meta={room.meta}
            title={room.title}
            description={room.description}
            href="#stay-request-form"
            actionLabel="Select below"
            icon={<BedDouble className="size-4" strokeWidth={1.75} />}
          />
        ))}
      </div>

      <div
        id="stay-request-form"
        className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
      >
        <GuestReservationForm
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          privacyNoticeApproved={
            process.env.GUEST_PRIVACY_NOTICE_APPROVED === "true"
          }
        />
        <aside className="space-y-5 lg:sticky lg:top-8">
          <InfoCard
            meta="A clear process"
            title="How stay requests work"
            icon={<CalendarCheck2 className="size-5" strokeWidth={1.7} />}
          >
            <ol className="mt-3 space-y-5">
              {[
                [
                  "01",
                  "Share your preferences",
                  "Choose dates, a room category and guest details.",
                ],
                [
                  "02",
                  "The hotel reviews",
                  "The team checks your request and follows up.",
                ],
                [
                  "03",
                  "Wait for confirmation",
                  "Your stay is confirmed only after the hotel says so.",
                ],
              ].map(([number, title, description]) => (
                <li className="flex gap-3.5" key={number}>
                  <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
                    {number}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      {title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </InfoCard>

          <InfoCard
            meta="Rates & payment"
            title="No payment at this stage"
            icon={<ShieldCheck className="size-5" strokeWidth={1.7} />}
          >
            Rates, taxes and payment arrangements are not collected by this
            request form. The hotel provides and confirms any quote directly.
          </InfoCard>
        </aside>
      </div>
    </PublicPage>
  );
}
