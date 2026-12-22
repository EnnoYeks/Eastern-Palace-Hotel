import type { Metadata } from "next";
import { Mail, MapPin, Phone } from "lucide-react";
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
      description="Official phone, email, WhatsApp and directions will appear here once the hotel confirms the channels it owns and wants guests to use."
    >
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderPanel
          label="Contact channels"
          title="Official details awaiting confirmation"
          icon={<Phone className="size-5" strokeWidth={1.7} />}
        >
          No phone number, email address or WhatsApp link is enabled on this
          preview. This avoids directing visitors to an unverified contact.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Directions"
          title="Verified directions will be added"
          icon={<MapPin className="size-5" strokeWidth={1.7} />}
        >
          The official street address, map coordinates and travel directions
          have not yet been confirmed by hotel management.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Enquiries"
          title="Enquiry forms are not active yet"
          icon={<Mail className="size-5" strokeWidth={1.7} />}
        >
          Contact, dining and event enquiry forms will be enabled after the
          hotel approves receiving contacts and privacy arrangements.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
