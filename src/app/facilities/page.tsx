import type { Metadata } from "next";
import { ConciergeBell, Trees, Wifi } from "lucide-react";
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
      title="Designed for comfort, outdoors and in."
      description="A clear guide to the hotel's facilities and guest services will be published here once confirmed with management."
    >
      <div className="mb-8 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] lg:grid lg:grid-cols-[1.25fr_1fr]">
        <div className="aspect-[16/10] w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)] lg:aspect-auto lg:min-h-[22rem]">
          <img
            src="/images/facilities-lounge.jpg"
            alt="Illustrative courtyard terrace and evening guest lounge with warm lantern lighting"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-center p-7 sm:p-10">
          <p className="text-xs tracking-[0.16em] text-[var(--accent)] uppercase">
            Courtyard & Lounge
          </p>
          <h2 className="font-display mt-3 text-3xl font-medium leading-tight text-[var(--foreground)] sm:text-4xl">
            Quiet garden seating from afternoon through dusk.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
            Illustrative preview of the guest lounge concept. Operating hours,
            accessibility details, and any service fees will be listed once
            approved by management.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderPanel
          label="At the hotel"
          title="Guest facilities"
          icon={<Trees className="size-5" strokeWidth={1.7} />}
        >
          Availability, accessibility, operating arrangements and any fees for
          hotel facilities are awaiting management confirmation.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Support"
          title="Guest services"
          icon={<ConciergeBell className="size-5" strokeWidth={1.7} />}
        >
          Service descriptions, hours, eligibility and additional charges remain
          pending verification before being advertised.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Arrival"
          title="Connectivity & parking"
          icon={<Wifi className="size-5" strokeWidth={1.7} />}
        >
          Verified details covering guest Wi-Fi, on-site parking, and arrival
          assistance will appear here once supplied.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
