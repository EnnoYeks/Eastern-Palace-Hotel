import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Accommodation",
  description:
    "Accommodation information for Eastern Palace Hotel will be published after room details and rates are verified.",
};

export default function AccommodationPage() {
  return (
    <PublicPage
      eyebrow="Stay"
      title="Accommodation details are being prepared."
      description="Room categories, amenities, rates and availability will be presented here once the hotel has confirmed the information."
    >
      <PlaceholderPanel label="Rooms" title="Room categories">
        The available room types, room count, occupancy limits, bed
        configurations and in-room features are not yet verified. No room
        descriptions or prices are being advertised at this stage.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Rates and availability"
        title="Clear information before any request."
      >
        Rates, taxes, meal plans and availability rules must be confirmed by
        hotel management. This prototype does not check live availability and
        does not accept accommodation requests.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Guest information"
        title="Policies will be published when approved."
      >
        Check-in and check-out times, cancellation terms, deposit requirements
        and accessibility information remain pending management confirmation.
      </PlaceholderPanel>
    </PublicPage>
  );
}
