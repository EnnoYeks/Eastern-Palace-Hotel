import type { Metadata } from "next";
import { WhatsAppInbox } from "@/components/admin/whatsapp-inbox";

export const metadata: Metadata = {
  title: "WhatsApp inbox",
  robots: { index: false, follow: false, noarchive: true },
};

export default function WhatsAppInboxPage() {
  return <WhatsAppInbox />;
}
