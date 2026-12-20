import type { Metadata } from "next";
import Link from "next/link";
import { IntegrationsConsole } from "@/components/admin/integrations-console";

export const metadata: Metadata = {
  title: "Integrations",
  robots: { index: false, follow: false, noarchive: true },
};

export default function IntegrationsPage() {
  return (
    <>
      <div
        style={{
          maxWidth: "80rem",
          margin: "1rem auto 0",
          padding: "0 1.25rem",
        }}
      >
        <Link className="ui-button ui-button-secondary" href="/admin/whatsapp">
          Open WhatsApp inbox
        </Link>
        <Link
          className="ui-button ui-button-secondary"
          href="/admin/whatsapp/consent"
          style={{ marginLeft: "0.75rem" }}
        >
          Record guest consent
        </Link>
        <Link
          className="ui-button ui-button-secondary"
          href="/admin/whatsapp/templates"
          style={{ marginLeft: "0.75rem" }}
        >
          Manage message templates
        </Link>
      </div>
      <IntegrationsConsole />
    </>
  );
}
