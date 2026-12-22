import type { Metadata } from "next";
import { CalendarCheck2, Leaf, UtensilsCrossed } from "lucide-react";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Restaurant",
  description:
    "Restaurant and dining information for Eastern Palace Hotel will be added after management verification.",
};

export default function RestaurantPage() {
  return (
    <PublicPage
      eyebrow="Dining"
      title="An unhurried table for morning to evening."
      description="This page will share the hotel's confirmed dining offer, menu information and table enquiry options once approved."
    >
      <div className="mb-8 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] lg:grid lg:grid-cols-[1.25fr_1fr]">
        <div className="aspect-[16/10] w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)] lg:aspect-auto lg:min-h-[22rem]">
          <img
            src="/images/restaurant-dining.jpg"
            alt="Illustrative evening dining room with warm oak tables and pendant lights"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col justify-center p-7 sm:p-10">
          <p className="text-xs tracking-[0.16em] text-[var(--accent)] uppercase">
            Main Dining Room
          </p>
          <h2 className="font-display mt-3 text-3xl font-medium leading-tight text-[var(--foreground)] sm:text-4xl">
            Warm lighting, natural oak, and attentive service.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
            Illustrative dining preview. Confirmed dishes, prices, service
            hours, and allergen details will be added here directly from the
            hotel kitchen team.
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <PlaceholderPanel
          label="Menus"
          title="Food & drink"
          icon={<UtensilsCrossed className="size-5" strokeWidth={1.7} />}
        >
          Menu items, prices, service times, dietary options and allergen
          information have not yet been supplied. No sample prices are shown.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Dietary care"
          title="Allergens & requests"
          icon={<Leaf className="size-5" strokeWidth={1.7} />}
        >
          Verified dietary options and kitchen accommodation notes will be
          published after management review.
        </PlaceholderPanel>
        <PlaceholderPanel
          label="Reservations"
          title="Dining enquiries"
          icon={<CalendarCheck2 className="size-5" strokeWidth={1.7} />}
        >
          Restaurant contact details and table-enquiry arrangements need
          management confirmation. Table booking is not active yet.
        </PlaceholderPanel>
      </div>
    </PublicPage>
  );
}
