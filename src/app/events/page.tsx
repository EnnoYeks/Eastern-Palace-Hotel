import type { Metadata } from "next";
import { CalendarDays, Users, UtensilsCrossed } from "lucide-react";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Events",
  description:
    "Event and function information for Eastern Palace Hotel will be published after venue details are confirmed.",
};

export default function EventsPage() {
  return (
    <PublicPage
      eyebrow="Meetings and events"
      title="Daylit spaces for thoughtful gatherings."
      description="Confirmed information about event spaces, setups and enquiry arrangements will be available here after management review."
    >
      <div className="mb-8 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] lg:grid lg:grid-cols-[1.25fr_1fr]">
        <div className="aspect-[16/10] w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)] lg:aspect-auto lg:min-h-[22rem]">
          <img
            src="/images/events-hall.jpg"
            alt="Illustrative sunlit event and meeting pavilion opening onto a garden terrace"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-center p-7 sm:p-10">
          <p className="text-xs tracking-[0.16em] text-[var(--accent)] uppercase">
            Garden Pavilion
          </p>
          <h2 className="font-display mt-3 text-3xl font-medium leading-tight text-[var(--foreground)] sm:text-4xl">
            Meetings, retreats, and private celebrations.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
            Illustrative venue preview. Confirmed capacities, equipment,
            accessibility notes, and package details will be added once reviewed
            by hotel leadership.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderPanel
          label="Spaces"
          title="Event & meeting rooms"
          icon={<Users className="size-5" strokeWidth={1.7} />}
        >
          Venue capacity, room layouts, equipment and accessibility options have
          not yet been verified. No capacity claims are listed here yet.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Hospitality"
          title="Catering & setups"
          icon={<UtensilsCrossed className="size-5" strokeWidth={1.7} />}
        >
          Refreshment packages, seating configurations and audio-visual options
          will be shared once approved by the events team.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Planning"
          title="Event enquiries"
          icon={<CalendarDays className="size-5" strokeWidth={1.7} />}
        >
          Event packages, rates and booking contacts remain pending. This page
          does not accept event bookings at this stage.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
