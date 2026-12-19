import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";
import { StatusNotice } from "@/components/ui";

export const metadata: Metadata = {
  title: "Website status",
  description:
    "Development and availability information for the Eastern Palace Hotel website.",
  robots: { index: false, follow: false },
};

export default function StatusPage() {
  return (
    <PublicPage
      eyebrow="Website status"
      title="A clear view of what is available."
      description="This page describes the current website prototype. It is not a live hotel operations or room-availability feed."
    >
      <StatusNotice
        title="Development preview"
        tone="warning"
        className="max-w-none"
      >
        The public website is under development. Accommodation, dining, event
        and contact enquiries are not being accepted here.
      </StatusNotice>
      <PlaceholderPanel label="Current scope" title="Public information pages">
        The website includes draft public pages for the hotel introduction,
        accommodation, facilities, restaurant, events, gallery and contact
        information. Hotel-specific details remain unpublished until verified.
      </PlaceholderPanel>
      <PlaceholderPanel label="Next milestones" title="What is being built">
        The next development work covers content approval workflows, enquiry
        handling, reservation requests and staff tools. These features are not
        active in this preview.
      </PlaceholderPanel>
    </PublicPage>
  );
}
