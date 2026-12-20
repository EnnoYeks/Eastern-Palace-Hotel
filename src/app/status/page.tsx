import type { Metadata } from "next";
import { GuestStatusLookup } from "@/components/reservations/guest-status-lookup";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Guest request status",
  description:
    "Privately view the status of an Eastern Palace Hotel accommodation request.",
  robots: { index: false, follow: false, noarchive: true },
};

export default function StatusPage() {
  return (
    <PublicPage
      eyebrow="Guest status"
      title="Your request, clearly accounted for."
      description="Use the private status link provided after submitting your accommodation request. Only limited request details are shown here."
    >
      <GuestStatusLookup />
    </PublicPage>
  );
}
