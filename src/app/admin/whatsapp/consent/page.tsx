import type { Metadata } from "next";
import { WhatsAppConsentConsole } from "@/components/admin/whatsapp-consent";

export const metadata: Metadata = {
  title: "WhatsApp guest consent",
  robots: { index: false, follow: false, noarchive: true },
};

export default function WhatsAppConsentPage() {
  return <WhatsAppConsentConsole />;
}
