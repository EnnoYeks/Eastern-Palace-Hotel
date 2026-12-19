import type { Metadata } from "next";
import { PlaceholderPanel } from "@/components/public/placeholder-panel";
import { PublicPage } from "@/components/public/public-page";

export const metadata: Metadata = {
  title: "Gallery",
  description:
    "View approved photography of Eastern Palace Hotel when management has supplied and cleared images for publication.",
};

export default function GalleryPage() {
  return (
    <PublicPage
      eyebrow="Gallery"
      title="A visual introduction, when the photographs are ready."
      description="The gallery will use current photographs supplied or approved by the hotel, with permission and accurate descriptions."
    >
      <PlaceholderPanel
        label="Photography"
        title="Approved hotel images will appear here."
      >
        No hotel photographs have been supplied with confirmed usage rights. We
        are deliberately avoiding stock images and generated imagery that could
        misrepresent the property.
      </PlaceholderPanel>
      <PlaceholderPanel
        label="Image standards"
        title="Current, accurate and respectful."
      >
        Published images will be checked for accuracy, image rights, guest
        privacy and descriptive alternative text before they are added.
      </PlaceholderPanel>
    </PublicPage>
  );
}
