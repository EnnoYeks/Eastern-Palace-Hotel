import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Official contact channels and directions for Eastern Palace Hotel will be published after management verification.",
};

export default function ContactPage() {
  return (
    <PublicPage
      eyebrow="Contact"
      title="The right contact details matter."
      description="Official phone, email, WhatsApp and directions will be displayed here once the hotel confirms the channels it owns and wants guests to use."
    >
      <PlaceholderPanel
        label="Contact channels"
        title="Official details are awaiting confirmation."
      >
        No phone number, email address or WhatsApp link is enabled on this
        prototype. This avoids directing visitors to an unverified or
        third-party contact.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Directions"
        title="Verified directions will be added."
      >
        The official address, map coordinates and travel directions have not yet
        been confirmed by hotel management.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Enquiries"
        title="Enquiry forms are not active yet."
      >
        Contact, dining and event enquiry forms will be enabled after the hotel
        approves the receiving contacts and the privacy and retention
        arrangements.
      </PlaceholderPanel>
    </PublicPage>
  );
}
