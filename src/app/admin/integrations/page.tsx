import type { Metadata } from "next";
import { IntegrationsConsole } from "@/components/admin/integrations-console";

export const metadata: Metadata = {
  title: "Integrations",
  robots: { index: false, follow: false, noarchive: true },
};

export default function IntegrationsPage() {
  return <IntegrationsConsole />;
}
