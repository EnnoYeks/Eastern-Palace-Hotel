import type { Metadata } from "next";
import {
  BedDouble,
  CalendarDays,
  Camera,
  Home,
  ShieldCheck,
  Trees,
  UtensilsCrossed,
} from "lucide-react";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";
import { galleryCards } from "@/lib/hotel-showcase";

const galleryIcons: Record<string, typeof Camera> = {
  exterior: Home,
  deluxe: BedDouble,
  executive: BedDouble,
  dining: UtensilsCrossed,
  terrace: Trees,
  pavilion: CalendarDays,
};

export const metadata: Metadata = {
  title: "Gallery",
  description:
    "View preview imagery of Eastern Palace Hotel. Management-approved photography will replace preview visuals before launch.",
};

export default function GalleryPage() {
  return (
    <PublicPage
      eyebrow="Gallery"
      title="Spaces of warmth and quiet calm."
      description="Browse preview cards showing the intended atmosphere across suites, dining, courtyard grounds, and event spaces."
    >
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {galleryCards.map((item) => {
          const Icon = galleryIcons[item.id] ?? Camera;
          return (
            <figure
              key={item.id}
              className="card-motion group flex flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]/45"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)]">
                <img
                  src={item.image}
                  alt={item.alt}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101416]/55 via-transparent to-transparent"
                />
                <div className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-lg border border-white/15 bg-[#101416]/65 text-[var(--accent-strong)] backdrop-blur-md">
                  <Icon className="size-4" strokeWidth={1.75} />
                </div>
              </div>
              <figcaption className="p-5">
                <p className="text-xs tracking-wide text-[var(--muted)]">
                  {item.meta}
                </p>
                <h2 className="font-display mt-1.5 text-2xl font-medium text-[var(--foreground)]">
                  {item.title}
                </h2>
              </figcaption>
            </figure>
          );
        })}
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <PlaceholderPanel
          label="Photography status"
          title="Illustrative preview visuals"
          icon={<Camera className="size-5" strokeWidth={1.7} />}
        >
          These images are design previews demonstrating the card layout and
          hospitality tone. Final publication will use current photographs
          supplied and cleared by hotel management.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Image standards"
          title="Current, accurate and respectful"
          icon={<ShieldCheck className="size-5" strokeWidth={1.7} />}
        >
          Published images are checked for accuracy, image rights, guest privacy
          and descriptive alternative text before going live.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
