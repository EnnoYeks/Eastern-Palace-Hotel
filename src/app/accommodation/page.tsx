import type { Metadata } from "next";
import { GuestReservationForm } from "@/components/reservations/guest-reservation-form";
import { PublicPage } from "@/components/public/public-page";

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
      description="Share your preferred dates and room category. The hotel team can review your request and contact you with the next steps. No room is reserved until the hotel confirms it."
    >
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <GuestReservationForm
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          privacyNoticeApproved={
            process.env.GUEST_PRIVACY_NOTICE_APPROVED === "true"
          }
        />
        <aside className="space-y-5 lg:sticky lg:top-8">
          <div className="ui-surface p-6">
            <p className="eyebrow">A clear process</p>
            <ol className="mt-5 space-y-5">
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
                <li className="flex gap-4" key={number}>
                  <span className="font-mono text-xs text-[var(--accent)]">
                    {number}
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {title}
                    </h2>
                    <p className="mt-1 text-xs leading-6 text-[var(--muted)]">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="border-l border-[var(--accent)]/60 pl-5">
            <p className="text-sm font-medium text-white">
              No payment at this stage
            </p>
            <p className="mt-2 text-xs leading-6 text-[var(--muted)]">
              Rates, taxes and payment arrangements are not displayed or
              collected by this request form. The hotel must provide and confirm
              any quote.
            </p>
          </div>
        </aside>
      </div>
    </PublicPage>
  );
}
