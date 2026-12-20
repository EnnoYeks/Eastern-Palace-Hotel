import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const providers = [
  {
    id: "email",
    name: "Transactional email",
    provider: "Provider selection pending",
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

type RegistryRow = {
  provider_key?: unknown;
  status?: unknown;
  account_label?: unknown;
  last_verified_at?: unknown;
  last_error_code?: unknown;
  updated_at?: unknown;
  sync_enabled?: unknown;
};

type AuditRow = {
  id?: unknown;
  provider_key?: unknown;
  action?: unknown;
  outcome?: unknown;
  safe_error_code?: unknown;
  created_at?: unknown;
};

const validProviders = new Set<string>(
  providers.map((provider) => provider.id),
);
const validStatuses = new Set([
  "not_connected",
  "pending",
  "connected",
  "disabled",
  "error",
]);

function serviceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function readRows<T>(
  baseUrl: string,
  table: string,
  query: URLSearchParams,
  headers: HeadersInit,
): Promise<T[]> {
  const response = await fetch(
    `${baseUrl}/rest/v1/${table}?${query.toString()}`,
    {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok) {
    throw new Error("Integration status is temporarily unavailable.");
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Integration status response was invalid.");
  }
  return rows as T[];
}

function googleCalendarOAuthReady(): boolean {
  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const encryptionKey = process.env.INTEGRATION_ENCRYPTION_KEY;
  if (
    !clientId ||
    !clientSecret ||
    !redirectUri ||
    !siteUrl ||
    !encryptionKey
  ) {
    return false;
  }
  try {
    const callback = new URL(redirectUri);
    const site = new URL(siteUrl);
    const key = Buffer.from(encryptionKey, "base64");
    return (
      callback.origin === site.origin &&
      callback.pathname === "/api/admin/integrations/google/callback" &&
      !callback.search &&
      !callback.hash &&
      key.length === 32 &&
      key.toString("base64") === encryptionKey &&
      (callback.protocol === "https:" ||
        (process.env.NODE_ENV === "development" &&
          callback.hostname === "localhost"))
    );
  } catch {
    return false;
  }
}

function whatsappWebhookReady(): boolean {
  return (
    process.env.WHATSAPP_WEBHOOK_ENABLED === "true" &&
    Boolean(process.env.WHATSAPP_APP_SECRET) &&
    Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) &&
    Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.RESERVATION_PROPERTY_ID) &&
    Boolean(
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
    )
  );
}

function whatsappConnectReady(): boolean {
  const key = process.env.INTEGRATION_ENCRYPTION_KEY;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !/^v[0-9]{1,3}\\.[0-9]+$/.test(process.env.WHATSAPP_API_VERSION || "") ||
    !key ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !serviceKey
  ) {
    return false;
  }
  const decoded = Buffer.from(key, "base64");
  return decoded.length === 32 && decoded.toString("base64") === key;
}

function calendarSyncWorkerReady(): boolean {
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const encryptionKey = process.env.INTEGRATION_ENCRYPTION_KEY;
  if (
    process.env.CALENDAR_SYNC_WORKER_ENABLED !== "true" ||
    !process.env.CALENDAR_SYNC_WORKER_SECRET ||
    process.env.CALENDAR_SYNC_WORKER_SECRET.length < 32 ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !serviceKey ||
    !process.env.GOOGLE_CALENDAR_CLIENT_ID ||
    !process.env.GOOGLE_CALENDAR_CLIENT_SECRET ||
    !encryptionKey
  ) {
    return false;
  }
  const key = Buffer.from(encryptionKey, "base64");
  return key.length === 32 && key.toString("base64") === encryptionKey;
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return NextResponse.json(
      { error: "Only hotel owners and managers can view integrations." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Integration registry is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const headers = serviceHeaders(serviceKey);
  const registryQuery = new URLSearchParams({
    select:
      "provider_key,status,account_label,last_verified_at,last_error_code,updated_at,sync_enabled",
    property_id: `eq.${auth.staff.propertyId}`,
    order: "updated_at.desc",
  });
  const auditQuery = new URLSearchParams({
    select: "id,provider_key,action,outcome,safe_error_code,created_at",
    property_id: `eq.${auth.staff.propertyId}`,
    order: "created_at.desc",
    limit: "12",
  });

  try {
    const controlsQuery = new URLSearchParams({
      select: "enabled",
      property_id: "eq." + auth.staff.propertyId,
      limit: "1",
    });
    const approvedTemplateQuery = new URLSearchParams({
      select: "id",
      property_id: "eq." + auth.staff.propertyId,
      status: "eq.approved",
      category: "eq.utility",
      parameter_count: "eq.0",
      limit: "1",
    });

    const [registryRows, auditRows, controlRows, approvedTemplates] =
      await Promise.all([
        readRows<RegistryRow>(
          baseUrl,
          "integration_connections",
          registryQuery,
          headers,
        ),
        readRows<AuditRow>(
          baseUrl,
          "integration_audit_events",
          auditQuery,
          headers,
        ),
        readRows<{ enabled?: unknown }>(
          baseUrl,
          "whatsapp_delivery_controls",
          controlsQuery,
          headers,
        ),
        readRows<{ id?: unknown }>(
          baseUrl,
          "whatsapp_templates",
          approvedTemplateQuery,
          headers,
        ),
      ]);

    const registry = new Map(
      registryRows
        .filter(
          (row) =>
            typeof row.provider_key === "string" &&
            validProviders.has(row.provider_key) &&
            typeof row.status === "string" &&
            validStatuses.has(row.status),
        )
        .map((row) => [row.provider_key as string, row]),
    );

    const integrations = providers.map((provider) => {
      const row = registry.get(provider.id);
      const status =
        typeof row?.status === "string" ? row.status : "not_connected";
      return {
        ...provider,
        status,
        accountLabel:
          typeof row?.account_label === "string" ? row.account_label : null,
        lastVerifiedAt:
          typeof row?.last_verified_at === "string"
            ? row.last_verified_at
            : null,
        lastErrorCode:
          typeof row?.last_error_code === "string" ? row.last_error_code : null,
        syncEnabled: row?.sync_enabled === true,
      };
    });

    const whatsappOutboundEnabled =
      controlRows.length === 1 && controlRows[0].enabled === true;
    const whatsappOutboundReady =
      process.env.WHATSAPP_OUTBOUND_ENABLED === "true" &&
      process.env.WHATSAPP_CONSENT_NOTICE_APPROVED === "true" &&
      /^[A-Za-z0-9._-]{1,40}$/.test(
        process.env.WHATSAPP_CONSENT_NOTICE_VERSION || "",
      ) &&
      (process.env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) >= 20 &&
      (process.env.WHATSAPP_CONSENT_NOTICE_TEXT?.trim().length ?? 0) <= 2000 &&
      process.env.NOTIFICATION_WORKER_ENABLED === "true" &&
      (process.env.NOTIFICATION_WORKER_SECRET?.length ?? 0) >= 32 &&
      whatsappConnectReady() &&
      registry.get("whatsapp")?.status === "connected" &&
      approvedTemplates.length > 0;

    const auditEvents = auditRows
      .filter(
        (row) =>
          typeof row.id === "string" &&
          typeof row.provider_key === "string" &&
          validProviders.has(row.provider_key) &&
          typeof row.action === "string" &&
          typeof row.outcome === "string" &&
          typeof row.created_at === "string",
      )
      .map((row) => ({
        id: row.id as string,
        provider: row.provider_key as string,
        action: row.action as string,
        outcome: row.outcome as string,
        errorCode:
          typeof row.safe_error_code === "string" ? row.safe_error_code : null,
        createdAt: row.created_at as string,
      }));

    return NextResponse.json(
      {
        role: auth.staff.role,
        notificationEngine: {
          status: "foundation_ready",
          adapterCount:
            whatsappOutboundEnabled && whatsappOutboundReady ? 1 : 0,
          dispatchEnabled: process.env.NOTIFICATION_WORKER_ENABLED === "true",
          message:
            "The durable notification queue is in place. WhatsApp delivery requires the deployment kill switch, owner control and consent checks; no scheduler is active.",
        },
        integrations,
        auditEvents,
        whatsappOutboundEnabled,
        connectionActions: {
          googleCalendarConnectReady: googleCalendarOAuthReady(),
          calendarSyncWorkerReady: calendarSyncWorkerReady(),
          whatsappWebhookReady: whatsappWebhookReady(),
          whatsappConnectReady: whatsappConnectReady(),
          whatsappOutboundReady,
        },
        controlsAvailable: true,
        controlsMessage:
          "Provider actions require verified owner or manager access, fresh authenticator verification and explicit management approval. Email and WhatsApp remain unavailable until their providers are configured.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Integration status is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
