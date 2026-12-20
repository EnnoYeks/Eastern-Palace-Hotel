import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const integrations = [
  {
    id: "email",
    name: "Transactional email",
    provider: "Provider selection pending",
    status: "not_connected",
    summary: "Reservation updates and guest enquiry replies.",
    detail:
      "The delivery queue is ready, but no email provider, sender identity or delivery adapter has been approved or connected.",
    requirements: [
      "Hotel-owned email provider account and verified sender domain",
      "Approved transactional templates and sender identity",
      "Guest communication preferences and delivery policy",
    ],
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    provider: "Meta WhatsApp Business Platform",
    status: "not_connected",
    summary: "Guest updates, enquiries and staff-managed conversations.",
    detail:
      "No hotel WhatsApp Business account or phone number is connected. No WhatsApp messages can currently be sent or received by the platform.",
    requirements: [
      "Hotel-owned Meta business and approved business phone number",
      "Approved templates, guest opt-in and opt-out handling",
      "Server-side credentials and verified webhook configuration",
    ],
  },
  {
    id: "google_calendar",
    name: "Google Calendar",
    provider: "Google Calendar API",
    status: "not_connected",
    summary: "A staff-facing projection of confirmed stays and operations.",
    detail:
      "Calendar sync is not connected. The hotel database remains the only reservation and room-inventory authority.",
    requirements: [
      "Hotel-owned Google account and approved OAuth application",
      "Least-privilege calendar access and secure token storage",
      "Approved event detail policy and reconciliation workflow",
    ],
  },
] as const;

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return NextResponse.json(
      { error: "Only hotel owners and managers can view integrations." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      role: auth.staff.role,
      notificationEngine: {
        status: "foundation_ready",
        adapterCount: 0,
        dispatchEnabled: false,
        message:
          "The durable notification queue is in place. No delivery adapters or scheduler are active.",
      },
      integrations,
      controlsAvailable: false,
      controlsMessage:
        "Connection controls will appear after hotel management approves provider ownership, credentials, consent rules and operating costs.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
