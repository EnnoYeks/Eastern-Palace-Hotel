import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "Privacy information for the Eastern Palace Hotel website development preview.",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <PublicPage
      eyebrow="Privacy information"
      title="Privacy information is being prepared."
      description="A final guest privacy notice requires review and approval by the hotel before any personal-data collection is enabled."
    >
      <PlaceholderPanel
        label="Current preview"
        title="No guest enquiry or booking forms are active."
      >
        This development preview does not offer active guest enquiry, dining,
        event or accommodation request forms. Do not submit personal or payment
        information through this website.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Before launch"
        title="A complete notice will be published."
      >
        Before any guest information is collected, the hotel must approve the
        purposes and legal basis for processing, the data collected, recipients,
        retention periods, security arrangements and how people can exercise
        their rights.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Questions"
        title="Contact details are pending verification."
      >
        The official privacy contact and data-controller details will be
        published after they are confirmed by hotel management.
      </PlaceholderPanel>
    </PublicPage>
  );
}
