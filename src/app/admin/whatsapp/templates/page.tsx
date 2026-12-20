import type { Metadata } from "next";
import { WhatsAppTemplates } from "@/components/admin/whatsapp-templates";

export const metadata: Metadata = {
  title: "WhatsApp message templates",
  robots: { index: false, follow: false, noarchive: true },
};

export default function WhatsAppTemplatesPage() {
  return <WhatsAppTemplates />;
}
