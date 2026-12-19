import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Facilities",
  description:
    "Explore verified facilities and services at Eastern Palace Hotel once details are approved by management.",
};

export default function FacilitiesPage() {
  return (
    <PublicPage
      eyebrow="Facilities and services"
      title="Useful details, not assumptions."
      description="A clear guide to the hotel's facilities and guest services will be added after each item has been checked with management."
    >
      <PlaceholderPanel label="At the hotel" title="Facilities">
        The availability, accessibility, operating arrangements and any fees for
        hotel facilities have not yet been confirmed. We will publish a factual
        list after management review.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Guest services"
        title="Services and practical support"
      >
        Service descriptions, hours, eligibility and any additional charges
        remain pending. No service is advertised as available until it has been
        verified.
      </PlaceholderPanel>
    </PublicPage>
  );
}
