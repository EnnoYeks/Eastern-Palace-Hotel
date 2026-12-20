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
      title="Your information deserves a clear explanation."
      description="The hotel has not yet approved its final guest privacy notice. For that reason, online accommodation requests remain disabled."
    >
      <div className="space-y-6">
        <PlaceholderPanel
          label="Current status"
          title="Guest data collection is not enabled."
        >
          The accommodation request form stays disabled until hotel management
          approves the privacy notice and explicitly enables the request
          service. Do not submit personal, payment or identity-document
          information through this development preview.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Information the request form is designed to ask for"
          title="Only details needed to respond to a stay request."
        >
          If the hotel approves and activates the service, the form will ask for
          a guest name, requested dates, room category, adult and child guest
          counts, and at least one contact method (email or phone). A short
          optional message may also be provided. The form does not request
          payment-card details or identity-document numbers.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Security and service providers"
          title="Abuse prevention is part of the request flow."
        >
          The planned request flow uses Cloudflare Turnstile for anti-abuse
          verification. The application stores keyed IP fingerprints for
          request and private status-link rate limiting rather than raw IP
          addresses in those rate-limit tables. Hosting and security providers
          may process connection data under their own terms.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Details still awaiting approval"
          title="The final notice must answer the important questions."
        >
          The hotel must confirm the data controller and privacy contact,
          purposes and legal basis, recipients and processors, retention and
          deletion periods, security arrangements, and how guests can exercise
          their rights. These details are not being guessed or presented as
          approved policy.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
