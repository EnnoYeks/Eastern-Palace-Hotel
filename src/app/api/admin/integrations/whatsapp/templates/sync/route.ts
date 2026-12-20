import { NextResponse } from "next/server";
import {
  decryptIntegrationSecrets,
  type EncryptedIntegrationSecrets,
} from "@/lib/integrations/secret-vault";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type MetaTemplate = {
  id?: unknown;
  name?: unknown;
  language?: unknown;
  status?: unknown;
  category?: unknown;
};

type RegisteredTemplate = {
  template_name?: unknown;
  language_code?: unknown;
  category?: unknown;
};

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) headers.Authorization = "Bearer " + key;
  return headers;
}

function category(
  value: unknown,
): "utility" | "authentication" | "marketing" | null {
  if (value === "AUTHENTICATION" || value === "authentication")
    return "authentication";
  if (value === "MARKETING" || value === "marketing") return "marketing";
  if (
    typeof value === "string" &&
    [
      "UTILITY",
      "utility",
      "ACCOUNT_UPDATE",
      "PAYMENT_UPDATE",
      "PERSONAL_FINANCE_UPDATE",
      "SHIPPING_UPDATE",
      "RESERVATION_UPDATE",
      "ISSUE_RESOLUTION",
      "APPOINTMENT_UPDATE",
      "TRANSPORTATION_UPDATE",
      "TICKET_UPDATE",
      "ALERT_UPDATE",
      "AUTO_REPLY",
      "TRANSACTIONAL",
      "FREE_SERVICE",
    ].includes(value)
  )
    return "utility";
  return null;
}

function status(
  value: unknown,
): "pending_review" | "approved" | "rejected" | "paused" {
  if (value === "APPROVED") return "approved";
  if (value === "PENDING" || value === "IN_APPEAL") return "pending_review";
  if (value === "REJECTED") return "rejected";
  if (
    typeof value === "string" &&
    [
      "PENDING_DELETION",
      "DELETED",
      "DISABLED",
      "PAUSED",
      "LIMIT_EXCEEDED",
      "ARCHIVED",
    ].includes(value)
  )
    return "paused";
  return "paused";
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return reply({ error: "Request origin is not allowed." }, 403);
  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return reply(
      { error: "Only hotel owners and managers can synchronize templates." },
      403,
    );
  }

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiVersion = process.env.WHATSAPP_API_VERSION;
  if (!base || !key || !apiVersion)
    return reply({ error: "WhatsApp template sync is not configured." }, 503);

  try {
    const connectionQuery = new URLSearchParams({
      select: "status,external_account_ref,business_account_ref",
      property_id: "eq." + auth.staff.propertyId,
      provider_key: "eq.whatsapp",
      limit: "1",
    });
    const secretQuery = new URLSearchParams({
      select: "ciphertext_base64,iv_base64,auth_tag_base64,key_version",
      property_id: "eq." + auth.staff.propertyId,
      provider_key: "eq.whatsapp",
      limit: "1",
    });
    const [connectionResponse, secretResponse] = await Promise.all([
      fetch(base + "/rest/v1/integration_connections?" + connectionQuery, {
        headers: serviceHeaders(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }),
      fetch(base + "/rest/v1/integration_secrets?" + secretQuery, {
        headers: serviceHeaders(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }),
    ]);
    if (!connectionResponse.ok || !secretResponse.ok)
      return reply({ error: "WhatsApp connection could not be read." }, 503);
    const connections: unknown = await connectionResponse.json();
    const secrets: unknown = await secretResponse.json();
    if (
      !Array.isArray(connections) ||
      !Array.isArray(secrets) ||
      connections.length !== 1 ||
      secrets.length !== 1
    ) {
      return reply(
        {
          error:
            "Connect and verify the hotel WhatsApp Business account first.",
        },
        409,
      );
    }

    const connection = connections[0] as {
      status?: unknown;
      external_account_ref?: unknown;
      business_account_ref?: unknown;
    };
    if (
      connection.status !== "connected" ||
      typeof connection.external_account_ref !== "string" ||
      !/^[0-9]{5,30}$/.test(connection.external_account_ref) ||
      typeof connection.business_account_ref !== "string" ||
      !/^[0-9]{5,30}$/.test(connection.business_account_ref)
    )
      return reply(
        { error: "The WhatsApp Business connection is incomplete." },
        409,
      );

    const secretRow = secrets[0] as {
      ciphertext_base64?: unknown;
      iv_base64?: unknown;
      auth_tag_base64?: unknown;
      key_version?: unknown;
    };
    if (
      typeof secretRow.ciphertext_base64 !== "string" ||
      typeof secretRow.iv_base64 !== "string" ||
      typeof secretRow.auth_tag_base64 !== "string" ||
      secretRow.key_version !== 1
    )
      return reply(
        { error: "The encrypted WhatsApp connection is invalid." },
        409,
      );

    const envelope: EncryptedIntegrationSecrets = {
      ciphertextBase64: secretRow.ciphertext_base64,
      ivBase64: secretRow.iv_base64,
      authTagBase64: secretRow.auth_tag_base64,
      keyVersion: 1,
    };
    const bundle = decryptIntegrationSecrets(
      auth.staff.propertyId,
      "whatsapp",
      envelope,
    );
    if (
      typeof bundle.access_token !== "string" ||
      typeof bundle.phone_number_id !== "string" ||
      typeof bundle.business_account_id !== "string" ||
      typeof bundle.api_version !== "string" ||
      bundle.phone_number_id !== connection.external_account_ref ||
      bundle.business_account_id !== connection.business_account_ref ||
      bundle.api_version !== apiVersion
    )
      return reply(
        {
          error:
            "The encrypted WhatsApp connection does not match its registry.",
        },
        409,
      );

    const metaTemplates: MetaTemplate[] = [];
    let after: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const params = new URLSearchParams({
        fields: "id,name,language,status,category",
        limit: "100",
      });
      if (after) params.set("after", after);
      const metaResponse = await fetch(
        "https://graph.facebook.com/" +
          apiVersion +
          "/" +
          connection.business_account_ref +
          "/message_templates?" +
          params,
        {
          headers: { Authorization: "Bearer " + bundle.access_token },
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        },
      );
      if (!metaResponse.ok)
        return reply(
          {
            error:
              "Meta template verification failed. No template statuses were changed.",
          },
          502,
        );
      const payload: unknown = await metaResponse.json();
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("data" in payload) ||
        !Array.isArray(payload.data)
      ) {
        return reply(
          {
            error:
              "Meta returned an invalid template list. No statuses were changed.",
          },
          502,
        );
      }
      metaTemplates.push(...(payload.data as MetaTemplate[]));
      const paging =
        "paging" in payload &&
        typeof payload.paging === "object" &&
        payload.paging !== null
          ? (payload.paging as {
              cursors?: { after?: unknown };
              next?: unknown;
            })
          : null;
      if (!paging?.next) break;
      const cursor = paging.cursors?.after;
      if (typeof cursor !== "string" || cursor.length > 500 || page === 9) {
        return reply(
          {
            error:
              "Meta returned an incomplete template list. No statuses were changed.",
          },
          502,
        );
      }
      after = cursor;
    }

    const registeredQuery = new URLSearchParams({
      select: "template_name,language_code,category",
      property_id: "eq." + auth.staff.propertyId,
      limit: "100",
    });
    const registeredResponse = await fetch(
      base + "/rest/v1/whatsapp_templates?" + registeredQuery,
      {
        headers: serviceHeaders(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!registeredResponse.ok)
      return reply({ error: "Registered templates could not be loaded." }, 503);
    const registered: unknown = await registeredResponse.json();
    if (!Array.isArray(registered))
      return reply({ error: "Registered template list was invalid." }, 503);

    let synced = 0;
    for (const row of registered as RegisteredTemplate[]) {
      if (
        typeof row.template_name !== "string" ||
        typeof row.language_code !== "string" ||
        typeof row.category !== "string"
      )
        continue;

      const meta = metaTemplates.find(
        (item) =>
          item.name === row.template_name &&
          item.language === row.language_code,
      );
      const mappedCategory = meta
        ? category(meta.category)
        : category(row.category);
      if (!mappedCategory) continue;

      const mappedStatus = meta ? status(meta.status) : "paused";
      if (!mappedStatus) continue;
      const metaId =
        meta && typeof meta.id === "string" && /^[0-9]{1,40}$/.test(meta.id)
          ? meta.id
          : null;
      if (mappedStatus === "approved" && !metaId) continue;

      const syncResponse = await fetch(
        base + "/rest/v1/rpc/sync_whatsapp_template_status",
        {
          method: "POST",
          headers: serviceHeaders(key),
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            p_property_id: auth.staff.propertyId,
            p_actor_user_id: auth.staff.userId,
            p_template_name: row.template_name,
            p_language_code: row.language_code,
            p_meta_template_id: mappedStatus === "approved" ? metaId : null,
            p_status: mappedStatus,
            p_category: mappedCategory,
          }),
        },
      );
      if (!syncResponse.ok)
        return reply(
          {
            error:
              "A template status could not be saved. Review the registry before retrying.",
          },
          503,
        );
      const saved = (await syncResponse.json()) as {
        status?: unknown;
        error?: unknown;
      };
      if (saved.status !== "synced" || saved.error)
        return reply(
          { error: "A template status was rejected by the registry." },
          409,
        );
      synced += 1;
    }
    return reply({ ok: true, synced });
  } catch {
    return reply(
      {
        error: "WhatsApp template synchronization is temporarily unavailable.",
      },
      503,
    );
  }
}
