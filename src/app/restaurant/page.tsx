import type { Metadata } from "next";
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
      title="The dining details are coming into focus."
      description="This page will share the hotel&apos;s confirmed dining offer, menu information and enquiry options when they are approved."
    >
      <PlaceholderPanel
        label="Food and drink"
        title="Menu and dietary information"
      >
        Menu items, prices, service times, dietary options and allergen
        information have not yet been supplied. We will not create sample dishes
        or prices that could be mistaken for the hotel&apos;s real menu.
      </PlaceholderPanel>
      <PlaceholderPanel label="Dining enquiries" title="How to enquire">
        Restaurant contact details and table-enquiry arrangements need
        management confirmation. No table reservation is being accepted through
        this website.
      </PlaceholderPanel>
    </PublicPage>
  );
}
