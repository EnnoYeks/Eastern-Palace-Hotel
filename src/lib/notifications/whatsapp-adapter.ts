import "server-only";

import {
  decryptIntegrationSecrets,
  type EncryptedIntegrationSecrets,
} from "@/lib/integrations/secret-vault";
import type { NotificationAdapter, NotificationDelivery } from "./worker";

type AdapterConfig = {
  supabaseUrl: string;
  serviceKey: string;
  propertyId: string;
  apiVersion: string;
  consentNoticeApproved: boolean;
  consentNoticeVersion: string;
  fetcher?: typeof fetch;
};

type Row = Record<string, unknown>;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const E164 = /^\+[1-9][0-9]{6,14}$/;

function headers(key: string): Record<string, string> {
  const value: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) value.Authorization = "Bearer " + key;
  return value;
}

function query(table: string, params: URLSearchParams): string {
  return table + "?" + params.toString();
}

export async function createWhatsAppNotificationAdapter(
  config: AdapterConfig,
): Promise<NotificationAdapter | null> {
  if (
    !config.consentNoticeApproved ||
    !/^[A-Za-z0-9._-]{1,40}$/.test(config.consentNoticeVersion) ||
    !UUID.test(config.propertyId) ||
    !config.serviceKey ||
    !/^https:\/\//.test(config.supabaseUrl) ||
    !/^v[0-9]{1,3}\.[0-9]+$/.test(config.apiVersion)
  )
    return null;

  const base = config.supabaseUrl.replace(/\/$/, "");
  const fetcher = config.fetcher ?? fetch;
  const requestHeaders = headers(config.serviceKey);

  async function read(
    table: string,
    params: URLSearchParams,
  ): Promise<Row[] | null> {
    try {
      const response = await fetcher(
        base + "/rest/v1/" + query(table, params),
        {
          headers: requestHeaders,
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) return null;
      const data: unknown = await response.json();
      return Array.isArray(data) ? (data as Row[]) : null;
    } catch {
      return null;
    }
  }

  async function isEnabled(): Promise<boolean> {
    const params = new URLSearchParams({
      select: "enabled",
      property_id: "eq." + config.propertyId,
      limit: "1",
    });
    const rows = await read("whatsapp_delivery_controls", params);
    return rows?.length === 1 && rows[0].enabled === true;
  }

  if (!(await isEnabled())) return null;

  return {
    async send(delivery: NotificationDelivery) {
      if (
        delivery.channel !== "whatsapp" ||
        !delivery.recipientRef ||
        !UUID.test(delivery.recipientRef) ||
        !/^[a-z][a-z0-9_]{2,79}$/.test(delivery.templateKey)
      )
        return {
          kind: "suppressed",
          errorCode: "invalid_recipient_or_template",
        };

      if (!(await isEnabled()))
        return { kind: "suppressed", errorCode: "whatsapp_delivery_paused" };

      const connectionParams = new URLSearchParams({
        select: "status,external_account_ref,business_account_ref",
        property_id: "eq." + config.propertyId,
        provider_key: "eq.whatsapp",
        limit: "1",
      });
      const secretParams = new URLSearchParams({
        select: "ciphertext_base64,iv_base64,auth_tag_base64,key_version",
        property_id: "eq." + config.propertyId,
        provider_key: "eq.whatsapp",
        limit: "1",
      });
      const templateParams = new URLSearchParams({
        select:
          "template_name,language_code,category,status,parameter_count,meta_template_id,verified_at",
        property_id: "eq." + config.propertyId,
        template_name: "eq." + delivery.templateKey,
        status: "eq.approved",
        category: "eq.utility",
        parameter_count: "eq.0",
        limit: "1",
      });
      const guestParams = new URLSearchParams({
        select: "phone_e164",
        property_id: "eq." + config.propertyId,
        id: "eq." + delivery.recipientRef,
        limit: "1",
      });
      const [connections, secrets, templates, guests] = await Promise.all([
        read("integration_connections", connectionParams),
        read("integration_secrets", secretParams),
        read("whatsapp_templates", templateParams),
        read("guests", guestParams),
      ]);
      if (!connections || !secrets || !templates || !guests) {
        return { kind: "retry", errorCode: "whatsapp_registry_unavailable" };
      }
      if (
        connections.length !== 1 ||
        connections[0].status !== "connected" ||
        typeof connections[0].external_account_ref !== "string" ||
        typeof connections[0].business_account_ref !== "string" ||
        secrets.length !== 1 ||
        templates.length !== 1 ||
        guests.length !== 1
      ) {
        return { kind: "suppressed", errorCode: "whatsapp_not_ready" };
      }

      const phone = guests[0].phone_e164;
      if (typeof phone !== "string" || !E164.test(phone)) {
        return { kind: "suppressed", errorCode: "guest_phone_unavailable" };
      }
      const waId = phone.slice(1);
      const preferenceParams = new URLSearchParams({
        select: "opted_in,consent_text_version",
        property_id: "eq." + config.propertyId,
        wa_id: "eq." + waId,
        opted_in: "eq.true",
        consent_text_version: "eq." + config.consentNoticeVersion,
        limit: "1",
      });
      const preferences = await read(
        "whatsapp_contact_preferences",
        preferenceParams,
      );
      if (!preferences)
        return { kind: "retry", errorCode: "whatsapp_consent_unavailable" };
      if (preferences.length !== 1 || preferences[0].opted_in !== true) {
        return { kind: "suppressed", errorCode: "whatsapp_consent_required" };
      }

      const template = templates[0];
      if (
        template.template_name !== delivery.templateKey ||
        typeof template.language_code !== "string" ||
        template.parameter_count !== 0 ||
        typeof template.meta_template_id !== "string" ||
        typeof template.verified_at !== "string"
      )
        return {
          kind: "suppressed",
          errorCode: "whatsapp_template_not_approved",
        };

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
        return {
          kind: "suppressed",
          errorCode: "whatsapp_credentials_unavailable",
        };

      let bundle: Record<string, string>;
      try {
        const envelope: EncryptedIntegrationSecrets = {
          ciphertextBase64: secretRow.ciphertext_base64,
          ivBase64: secretRow.iv_base64,
          authTagBase64: secretRow.auth_tag_base64,
          keyVersion: 1,
        };
        bundle = decryptIntegrationSecrets(
          config.propertyId,
          "whatsapp",
          envelope,
        );
      } catch {
        return {
          kind: "suppressed",
          errorCode: "whatsapp_credentials_unavailable",
        };
      }
      if (
        typeof bundle.access_token !== "string" ||
        typeof bundle.phone_number_id !== "string" ||
        bundle.phone_number_id !== connections[0].external_account_ref ||
        bundle.business_account_id !== connections[0].business_account_ref ||
        bundle.api_version !== config.apiVersion
      )
        return {
          kind: "suppressed",
          errorCode: "whatsapp_credentials_mismatch",
        };

      try {
        const response = await fetcher(
          "https://graph.facebook.com/" +
            config.apiVersion +
            "/" +
            bundle.phone_number_id +
            "/messages",
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + bundle.access_token,
              "Content-Type": "application/json",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(12000),
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: waId,
              type: "template",
              template: {
                name: template.template_name,
                language: { code: template.language_code },
              },
            }),
          },
        );
        if (response.status === 429)
          return { kind: "retry", errorCode: "meta_rate_limited" };
        if (response.status >= 500)
          return { kind: "retry", errorCode: "meta_unavailable" };
        if (!response.ok)
          return {
            kind: "dead",
            errorCode:
              response.status === 401 || response.status === 403
                ? "meta_auth_rejected"
                : "meta_message_rejected",
          };
        const payload: unknown = await response.json();
        if (
          typeof payload !== "object" ||
          payload === null ||
          !("messages" in payload) ||
          !Array.isArray(payload.messages) ||
          typeof payload.messages[0] !== "object" ||
          payload.messages[0] === null ||
          !("id" in payload.messages[0]) ||
          typeof payload.messages[0].id !== "string" ||
          payload.messages[0].id.length > 200
        )
          return { kind: "retry", errorCode: "meta_invalid_response" };
        return { kind: "delivered", providerMessageId: payload.messages[0].id };
      } catch {
        return { kind: "retry", errorCode: "meta_unavailable" };
      }
    },
  };
}
