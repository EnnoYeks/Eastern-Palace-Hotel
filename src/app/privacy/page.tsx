import type { Metadata } from "next";
import { ClipboardList, FileCheck2, Lock, ShieldCheck } from "lucide-react";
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
      <div className="grid gap-6 md:grid-cols-2">
        <PlaceholderPanel
          label="Current status"
          title="Guest data collection is not enabled"
          icon={<Lock className="size-5" strokeWidth={1.7} />}
        >
          The accommodation request form stays disabled until hotel management
          approves the privacy notice and explicitly enables the request
          service. Do not submit personal, payment or identity-document
          information through this preview.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Details the form is designed to collect"
          title="Only what is needed for a stay request"
          icon={<ClipboardList className="size-5" strokeWidth={1.7} />}
        >
          When activated, the form will ask for a guest name, requested dates,
          room category, guest counts, and at least one contact method (email or
          phone). No payment-card or ID numbers are requested.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Security and service providers"
          title="Abuse prevention is built in"
          icon={<ShieldCheck className="size-5" strokeWidth={1.7} />}
        >
          The planned request flow uses Cloudflare Turnstile for anti-abuse
          verification. Keyed IP fingerprints are used for rate limiting rather
          than raw IP addresses in rate-limit tables.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Details awaiting approval"
          title="Final notice must answer key questions"
          icon={<FileCheck2 className="size-5" strokeWidth={1.7} />}
        >
          The hotel must confirm the data controller, privacy contact, legal
          basis, processors, retention periods, and guest rights process before
          collecting live requests.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
