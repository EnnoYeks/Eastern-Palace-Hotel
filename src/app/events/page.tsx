import type { Metadata } from "next";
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
      title="Planning starts with the right information."
      description="Confirmed information about event spaces, facilities and enquiry arrangements will be available here after review by the hotel."
    >
      <PlaceholderPanel label="Spaces" title="Event and function spaces">
        Venue capacity, room layouts, available equipment, accessibility and
        setup options have not yet been verified. No capacity or facility claims
        are being made.
      </PlaceholderPanel>
      <PlaceholderPanel label="Planning" title="Event enquiries">
        Event packages, catering options, rates and booking contacts remain
        pending. This page does not confirm event availability or accept event
        bookings.
      </PlaceholderPanel>
    </PublicPage>
  );
}
