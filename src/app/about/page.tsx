import type { Metadata } from "next";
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
      description="This is where the hotel&apos;s story, people and approach to hospitality will be introduced using information approved by its management."
    >
      <PlaceholderPanel
        label="Our story"
        title="A proper introduction is being prepared."
      >
        The hotel&apos;s history, ownership-approved description and milestones have
        not yet been supplied. We will add them here once the details have been
        confirmed.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="People and service"
        title="Meet the people behind the welcome."
      >
        Staff names, roles, service commitments and team photography require
        management approval before publication.
      </PlaceholderPanel>
      <PlaceholderPanel label="Location" title="Find us in Bududa.">
        The verified street address, map pin and travel directions are still
        awaiting confirmation. We will not publish an estimated location as an
        official hotel address.
      </PlaceholderPanel>
    </PublicPage>
  );
}
