import type { Metadata } from "next";
import { Compass, MapPin, Users } from "lucide-react";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn about Eastern Palace Hotel. Verified hotel information will be published after management review.",
};

export default function AboutPage() {
  return (
    <PublicPage
      eyebrow="About Eastern Palace"
      title="The story, told with care."
      description="This is where the hotel's story, people and approach to hospitality will be introduced using details approved by management."
    >
      <div className="mb-8 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] lg:grid lg:grid-cols-[1.25fr_1fr]">
        <div className="aspect-[16/10] w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)] lg:aspect-auto lg:min-h-[22rem]">
          <img
            src="/images/hotel-hero.jpg"
            alt="Illustrative exterior view of a stone and timber hillside hotel in the East African highlands"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-center p-7 sm:p-10">
          <p className="text-xs tracking-[0.16em] text-[var(--accent)] uppercase">
            Bududa · Uganda
          </p>
          <h2 className="font-display mt-3 text-3xl font-medium leading-tight text-[var(--foreground)] sm:text-4xl">
            Hospitality rooted in clarity and warm welcome.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
            Illustrative property preview. Verified history, ownership notes,
            and official property photography will appear here after final
            review.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderPanel
          label="Our story"
          title="A proper introduction is being prepared"
          icon={<Compass className="size-5" strokeWidth={1.7} />}
        >
          The hotel&apos;s history, ownership-approved description and
          milestones have not yet been supplied and will be added once
          confirmed.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="People and service"
          title="Meet the people behind the welcome"
          icon={<Users className="size-5" strokeWidth={1.7} />}
        >
          Staff names, roles, service commitments and team photography require
          management approval before publication.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Location"
          title="Find us in Bududa"
          icon={<MapPin className="size-5" strokeWidth={1.7} />}
        >
          The verified street address, map pin and travel directions are still
          awaiting confirmation before going live.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
