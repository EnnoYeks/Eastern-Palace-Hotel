"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Integration = {
  id: string;
  name: string;
  provider: string;
  status: "not_connected" | "pending" | "connected" | "disabled" | "error";
  accountLabel: string | null;
  lastVerifiedAt: string | null;
  lastErrorCode: string | null;
  syncEnabled: boolean;
  summary: string;
  detail: string;
  requirements: string[];
};

type IntegrationsPayload = {
  role: "owner" | "manager";
  notificationEngine: {
    status: string;
    adapterCount: number;
    dispatchEnabled: boolean;
    message: string;
  };
  integrations: Integration[];
  whatsappOutboundEnabled: boolean;
  auditEvents: {
    id: string;
    provider: string;
    action: string;
    outcome: string;
    errorCode: string | null;
    createdAt: string;
  }[];
  connectionActions: {
    googleCalendarConnectReady: boolean;
    calendarSyncWorkerReady: boolean;
    whatsappWebhookReady: boolean;
    whatsappConnectReady: boolean;
    whatsappOutboundReady: boolean;
  };
  controlsAvailable: boolean;
  controlsMessage: string;
};

export function IntegrationsConsole() {
  const [data, setData] = useState<IntegrationsPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [actionBusy, setActionBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [connectionNotice, setConnectionNotice] = useState("");
  const [whatsappAccessToken, setWhatsappAccessToken] = useState("");
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState("");
  const [whatsappBusinessAccountId, setWhatsappBusinessAccountId] =
    useState("");
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [whatsappError, setWhatsappError] = useState("");
  const [whatsappNotice, setWhatsappNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/integrations", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const googleStatus = new URLSearchParams(window.location.search).get(
          "google",
        );
        const notices: Record<string, string> = {
          connected:
            "Google Calendar was connected and verified. Sync remains disabled until management enables it.",
          reauth_required:
            "The connection took too long. Sign in again and complete fresh authenticator verification.",
          consent_denied: "Google Calendar access was not granted.",
          state_invalid:
            "The Google connection could not be verified. Start again from the Integrations page.",
          setup_incomplete:
            "Google Calendar setup is incomplete. No connection was created.",
          refresh_token_missing:
            "Google did not return offline access. Reconnect after the OAuth app is approved.",
          calendar_access_failed:
            "The Google account does not have the required Calendar access.",
        };
        if (active && googleStatus) {
          setConnectionNotice(
            notices[googleStatus] ||
              "Google Calendar connection was not completed.",
          );
        }
        const result = (await response.json().catch(() => ({}))) as
          IntegrationsPayload | { error?: string };
        if (!response.ok) {
          throw new Error(
            "error" in result && result.error
              ? result.error
              : "Integrations could not be loaded.",
          );
        }
        if (active) setData(result as IntegrationsPayload);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Integrations could not be loaded.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function connectGoogleCalendar() {
    setConnectionBusy(true);
    setConnectionError("");
    try {
      const response = await fetch("/api/admin/integrations/google/start", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = (await response.json().catch(() => ({}))) as {
        authorizationUrl?: string;
        error?: string;
      };
      if (!response.ok || !result.authorizationUrl) {
        throw new Error(
          result.error || "Google Calendar connection could not start.",
        );
      }
      const authorizationUrl = new URL(result.authorizationUrl);
      if (
        authorizationUrl.origin !== "https://accounts.google.com" ||
        authorizationUrl.pathname !== "/o/oauth2/v2/auth"
      ) {
        throw new Error(
          "Google returned an invalid authorization destination.",
        );
      }
      window.location.href = authorizationUrl.toString();
    } catch (cause) {
      setConnectionError(
        cause instanceof Error
          ? cause.message
          : "Google Calendar connection could not start.",
      );
    } finally {
      setConnectionBusy(false);
    }
  }

  async function connectWhatsApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWhatsappBusy(true);
    setWhatsappError("");
    setWhatsappNotice("");
    try {
      const response = await fetch("/api/admin/integrations/whatsapp/connect", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: whatsappAccessToken,
          phoneNumberId: whatsappPhoneNumberId.trim(),
          businessAccountId: whatsappBusinessAccountId.trim(),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        accountLabel?: string;
      };
      if (!response.ok) {
        throw new Error(
          result.error || "WhatsApp Business could not be connected.",
        );
      }
      setWhatsappAccessToken("");
      setWhatsappNotice(
        (result.accountLabel || "WhatsApp Business") +
          " was verified and connected. Message delivery remains disabled.",
      );
      window.location.reload();
    } catch (cause) {
      setWhatsappError(
        cause instanceof Error
          ? cause.message
          : "WhatsApp Business could not be connected.",
      );
    } finally {
      setWhatsappBusy(false);
      setWhatsappAccessToken("");
    }
  }

  async function manageIntegration(
    providerKey: string,
    action: "disable" | "disconnect" | "enable_sync" | "disable_sync",
  ) {
    if (
      action === "enable_sync" &&
      !window.confirm(
        "Enable outbound Google Calendar projection? Only staff-confirmed stays will be sent, and guest names and room details are excluded.",
      )
    ) {
      return;
    }
    const actionKey = providerKey + ":" + action;
    setActionBusy(actionKey);
    setActionError("");
    try {
      const response = await fetch("/api/admin/integrations/manage", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerKey, action }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        syncEnabled?: boolean;
      };
      if (!response.ok) {
        throw new Error(result.error || "The integration action failed.");
      }
      window.location.reload();
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "The integration action failed.",
      );
    } finally {
      setActionBusy("");
    }
  }

  async function manageWhatsAppOutbound(enable: boolean) {
    if (
      enable &&
      !window.confirm(
        "Enable WhatsApp template notifications for guests who have recorded opt-in? Only Meta-verified utility templates with no parameters can be sent. You can pause delivery here at any time.",
      )
    )
      return;

    setActionBusy(
      enable ? "whatsapp:enable_outbound" : "whatsapp:disable_outbound",
    );
    setActionError("");
    try {
      const response = await fetch(
        "/api/admin/integrations/whatsapp/outbound",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: enable ? "enable" : "disable" }),
        },
      );
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok)
        throw new Error(
          result.error || "WhatsApp delivery settings could not be changed.",
        );
      window.location.reload();
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "WhatsApp delivery settings could not be changed.",
      );
    } finally {
      setActionBusy("");
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/admin/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      window.location.assign("/admin");
    }
  }

  return (
    <main className="staff-app-shell">
      <header className="staff-topbar">
        <Link
          className="staff-brand-lockup"
          href="/admin"
          aria-label="Eastern Palace staff home"
        >
          <div className="staff-mark" aria-hidden="true">
            EP
          </div>
          <div>
            <p className="eyebrow">Eastern Palace Hotel</p>
            <span>Staff workspace</span>
          </div>
        </Link>
        <div className="staff-topbar-right">
          <span className="staff-role-chip">{data?.role || "Management"}</span>
          <button
            className="staff-quiet-button"
            type="button"
            onClick={signOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>

      <div className="staff-workspace">
        <aside className="staff-sidebar" aria-label="Management navigation">
          <p className="staff-sidebar-label">WORKSPACE</p>
          <Link className="staff-side-link" href="/admin">
            <span aria-hidden="true">▤</span> Reservations
          </Link>
          <Link
            className="staff-side-link is-active"
            href="/admin/integrations"
            aria-current="page"
          >
            <span aria-hidden="true">◈</span> Integrations
          </Link>
          <div className="staff-sidebar-note">
            <span className="staff-live-dot" aria-hidden="true" />
            <div>
              <strong>Management access</strong>
              <small>Verified staff session</small>
            </div>
          </div>
          <div className="staff-sidebar-footer">
            <p>
              External services stay inactive until management approves them.
            </p>
          </div>
        </aside>

        <section
          className="staff-main integrations-main"
          aria-labelledby="integrations-title"
        >
          <div className="staff-page-heading integrations-heading">
            <div>
              <p className="eyebrow">Management · Connections</p>
              <h1 id="integrations-title">
                Integrations<span>.</span>
              </h1>
              <p>
                One place to understand the services connected to the hotel,
                what they do and what is still needed before activation.
              </p>
            </div>
            <Link className="staff-outline-button" href="/admin">
              ← Reservation inbox
            </Link>
          </div>

          {loading ? (
            <div className="staff-empty-state" role="status">
              <div className="staff-spinner" aria-hidden="true" />
              <h2>Checking connection status</h2>
              <p>Verifying your management access and integration settings.</p>
            </div>
          ) : error ? (
            <div className="integrations-error" role="alert">
              <span className="integrations-status-icon" aria-hidden="true">
                !
              </span>
              <div>
                <h2>Integrations are unavailable</h2>
                <p>{error}</p>
                <Link className="staff-outline-button" href="/admin">
                  Return to staff sign-in
                </Link>
              </div>
            </div>
          ) : data ? (
            <>
              {connectionNotice ? (
                <div className="integrations-notice" role="status">
                  {connectionNotice}
                </div>
              ) : null}
              <section
                className="integrations-overview"
                aria-label="Integration overview"
              >
                <div className="integrations-overview-copy">
                  <span className="integrations-kicker">SYSTEM FOUNDATION</span>
                  <h2>Ready for controlled connections.</h2>
                  <p>{data.notificationEngine.message}</p>
                </div>
                <div className="integrations-overview-stats">
                  <div>
                    <strong>{data.integrations.length}</strong>
                    <span>Planned services</span>
                  </div>
                  <div>
                    <strong>{data.notificationEngine.adapterCount}</strong>
                    <span>Active adapters</span>
                  </div>
                  <div>
                    <strong>
                      {data.notificationEngine.dispatchEnabled ? "On" : "Off"}
                    </strong>
                    <span>Delivery dispatch</span>
                  </div>
                </div>
              </section>

              <div className="integrations-section-heading">
                <div>
                  <p className="eyebrow">SERVICE DIRECTORY</p>
                  <h2>Hotel connections</h2>
                </div>
                <span className="integrations-count">03 SERVICES</span>
              </div>

              <div className="integrations-grid">
                {data.integrations.map((integration) => (
                  <article className="integration-card" key={integration.id}>
                    <div className="integration-card-top">
                      <div
                        className={
                          "integration-symbol integration-symbol-" +
                          integration.id
                        }
                        aria-hidden="true"
                      >
                        {integration.id === "email"
                          ? "✉"
                          : integration.id === "whatsapp"
                            ? "◉"
                            : "▦"}
                      </div>
                      <span className="integration-state">
                        <span aria-hidden="true" />
                        {integration.status.replaceAll("_", " ")}
                        {integration.id === "google_calendar" &&
                        integration.syncEnabled
                          ? " · sync enabled"
                          : ""}
                      </span>
                    </div>
                    <p className="integration-provider">
                      {integration.provider}
                    </p>
                    <h3>{integration.name}</h3>
                    <p className="integration-summary">{integration.summary}</p>
                    {integration.id === "google_calendar" &&
                    integration.status === "connected" ? (
                      <p className="integration-sync-note">
                        {integration.syncEnabled
                          ? data.connectionActions.calendarSyncWorkerReady
                            ? "Confirmed stays are queued for manual dispatch. No automatic scheduler is configured."
                            : "Calendar sync is enabled, but the worker is not ready. No events are being dispatched."
                          : "Calendar projection is paused. No events are being sent."}
                      </p>
                    ) : null}
                    {integration.id === "whatsapp" ? (
                      <p className="integration-sync-note" role="status">
                        {data.connectionActions.whatsappWebhookReady
                          ? "Inbound webhook is configured. Outbound messaging remains disabled until an approved sender, templates, consent policy and delivery adapter are verified."
                          : "Inbound webhook is not configured. No WhatsApp messages are currently received or sent."}
                      </p>
                    ) : null}
                    {integration.id === "whatsapp" &&
                    integration.status !== "connected" &&
                    integration.status !== "disabled" ? (
                      data.connectionActions.whatsappConnectReady ? (
                        <form className="staff-form" onSubmit={connectWhatsApp}>
                          <label className="staff-field">
                            Meta access token
                            <input
                              type="password"
                              autoComplete="off"
                              value={whatsappAccessToken}
                              onChange={(event) =>
                                setWhatsappAccessToken(event.target.value)
                              }
                              minLength={20}
                              maxLength={4096}
                              required
                              disabled={whatsappBusy}
                            />
                          </label>
                          <label className="staff-field">
                            WhatsApp phone number ID
                            <input
                              type="text"
                              autoComplete="off"
                              value={whatsappPhoneNumberId}
                              onChange={(event) =>
                                setWhatsappPhoneNumberId(event.target.value)
                              }
                              pattern="[A-Za-z0-9_-]{1,200}"
                              maxLength={200}
                              required
                              disabled={whatsappBusy}
                            />
                          </label>
                          <label className="staff-field">
                            WhatsApp Business Account ID
                            <input
                              type="text"
                              autoComplete="off"
                              value={whatsappBusinessAccountId}
                              onChange={(event) =>
                                setWhatsappBusinessAccountId(event.target.value)
                              }
                              pattern="[0-9]{5,30}"
                              maxLength={30}
                              required
                              disabled={whatsappBusy}
                            />
                          </label>
                          <button
                            className="staff-outline-button integration-connect-button"
                            type="submit"
                            disabled={
                              whatsappBusy ||
                              whatsappAccessToken.length < 20 ||
                              whatsappPhoneNumberId.trim().length < 1 ||
                              whatsappBusinessAccountId.trim().length < 5
                            }
                          >
                            {whatsappBusy
                              ? "Verifying with Meta…"
                              : "Verify and connect WhatsApp"}
                          </button>
                          <p className="integration-sync-note">
                            The token is submitted directly to the hotel server,
                            encrypted before storage and never shown again.
                            Connecting does not enable outbound messages.
                          </p>
                          {whatsappError ? (
                            <p className="integrations-error" role="alert">
                              {whatsappError}
                            </p>
                          ) : null}
                          {whatsappNotice ? (
                            <p className="integrations-notice" role="status">
                              {whatsappNotice}
                            </p>
                          ) : null}
                        </form>
                      ) : (
                        <p className="integration-pending-note">
                          Secure connection setup is pending server-side
                          configuration. No WhatsApp account is connected.
                        </p>
                      )
                    ) : null}
                    <p className="integration-detail">
                      {integration.status === "connected"
                        ? "Verified account: " +
                          (integration.accountLabel || "Provider verified")
                        : integration.status === "error"
                          ? "Connection error: " +
                            (integration.lastErrorCode ||
                              "verification_required")
                          : integration.detail}
                    </p>
                    {integration.lastVerifiedAt ? (
                      <p className="integration-verified">
                        Last verified{" "}
                        {new Date(integration.lastVerifiedAt).toLocaleString()}
                      </p>
                    ) : null}
                    <div className="integration-requirements">
                      <h4>Before activation</h4>
                      <ul>
                        {integration.requirements.map((requirement) => (
                          <li key={requirement}>{requirement}</li>
                        ))}
                      </ul>
                    </div>
                    {integration.status === "connected" ||
                    integration.status === "disabled" ||
                    integration.status === "pending" ||
                    integration.status === "error" ? (
                      <div className="integration-actions">
                        {integration.status === "connected" &&
                        integration.id === "google_calendar" ? (
                          integration.syncEnabled ||
                          data.connectionActions.calendarSyncWorkerReady ? (
                            <button
                              className="staff-quiet-button"
                              type="button"
                              onClick={() =>
                                void manageIntegration(
                                  integration.id,
                                  integration.syncEnabled
                                    ? "disable_sync"
                                    : "enable_sync",
                                )
                              }
                              disabled={actionBusy !== ""}
                            >
                              {actionBusy ===
                              integration.id +
                                (integration.syncEnabled
                                  ? ":disable_sync"
                                  : ":enable_sync")
                                ? integration.syncEnabled
                                  ? "Pausing sync…"
                                  : "Enabling sync…"
                                : integration.syncEnabled
                                  ? "Pause calendar sync"
                                  : "Enable calendar sync"}
                            </button>
                          ) : (
                            <p className="integration-pending-note">
                              Sync worker setup is pending. Calendar projection
                              cannot be enabled yet.
                            </p>
                          )
                        ) : integration.status === "connected" ? (
                          <button
                            className="staff-quiet-button"
                            type="button"
                            onClick={() =>
                              void manageIntegration(integration.id, "disable")
                            }
                            disabled={actionBusy !== ""}
                          >
                            {actionBusy === integration.id + ":disable"
                              ? "Disabling…"
                              : "Disable"}
                          </button>
                        ) : null}
                        <button
                          className="staff-outline-button"
                          type="button"
                          onClick={() =>
                            void manageIntegration(integration.id, "disconnect")
                          }
                          disabled={actionBusy !== ""}
                        >
                          {actionBusy === integration.id + ":disconnect"
                            ? "Disconnecting…"
                            : "Disconnect"}
                        </button>
                      </div>
                    ) : null}
                    {integration.id === "google_calendar" &&
                    integration.status !== "connected" &&
                    integration.status !== "disabled" ? (
                      data.connectionActions.googleCalendarConnectReady ? (
                        <button
                          className="staff-outline-button integration-connect-button"
                          type="button"
                          onClick={() => void connectGoogleCalendar()}
                          disabled={connectionBusy}
                        >
                          {connectionBusy
                            ? "Preparing secure connection…"
                            : "Connect Google Calendar"}
                        </button>
                      ) : (
                        <p className="integration-pending-note">
                          OAuth setup pending. No provider account is connected.
                        </p>
                      )
                    ) : null}
                    {integration.id === "whatsapp" &&
                    integration.status === "connected" ? (
                      <div className="integration-actions">
                        {data.whatsappOutboundEnabled ? (
                          <button
                            className="staff-quiet-button"
                            type="button"
                            onClick={() => void manageWhatsAppOutbound(false)}
                            disabled={actionBusy !== ""}
                          >
                            {actionBusy === "whatsapp:disable_outbound"
                              ? "Pausing delivery…"
                              : "Pause outbound messages"}
                          </button>
                        ) : data.connectionActions.whatsappOutboundReady ? (
                          <button
                            className="staff-outline-button"
                            type="button"
                            onClick={() => void manageWhatsAppOutbound(true)}
                            disabled={actionBusy !== ""}
                          >
                            {actionBusy === "whatsapp:enable_outbound"
                              ? "Enabling delivery…"
                              : "Enable outbound messages"}
                          </button>
                        ) : (
                          <p className="integration-pending-note">
                            Outbound delivery is locked until the hotel-approved
                            consent notice, server safety switch and a
                            Meta-verified utility template are ready.
                          </p>
                        )}
                      </div>
                    ) : null}
                    <div className="integration-card-footer">
                      <span>
                        {integration.status === "connected"
                          ? "Provider verified"
                          : integration.status === "disabled"
                            ? "Connection disabled"
                            : "Awaiting management approval"}
                      </span>
                      <span
                        className="integration-lock"
                        aria-label="Connection locked"
                      >
                        ◈
                      </span>
                    </div>
                  </article>
                ))}
              </div>

              {actionError ? (
                <div className="integrations-error" role="alert">
                  <p>{actionError}</p>
                </div>
              ) : null}

              {connectionError ? (
                <div className="integrations-error" role="alert">
                  <p>{connectionError}</p>
                </div>
              ) : null}

              <section
                className="integrations-audit"
                aria-labelledby="integrations-audit-title"
              >
                <div className="integrations-section-heading">
                  <div>
                    <p className="eyebrow">SECURITY HISTORY</p>
                    <h2 id="integrations-audit-title">
                      Recent integration activity
                    </h2>
                  </div>
                  <span className="integrations-count">
                    {data.auditEvents.length} EVENTS
                  </span>
                </div>
                {data.auditEvents.length ? (
                  <ol className="integrations-audit-list">
                    {data.auditEvents.map((event) => (
                      <li key={event.id}>
                        <span
                          className={
                            "integrations-audit-outcome is-" + event.outcome
                          }
                          aria-hidden="true"
                        />
                        <div>
                          <strong>{event.action.replaceAll("_", " ")}</strong>
                          <span>{event.provider.replaceAll("_", " ")}</span>
                        </div>
                        <time dateTime={event.createdAt}>
                          {new Date(event.createdAt).toLocaleString()}
                        </time>
                        {event.errorCode ? (
                          <code>{event.errorCode}</code>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="integrations-audit-empty">
                    <strong>No integration changes recorded</strong>
                    <p>
                      Connection attempts and management actions will appear
                      here as they occur.
                    </p>
                  </div>
                )}
              </section>

              <section
                className="integrations-guardrail"
                aria-labelledby="integrations-guardrail-title"
              >
                <div className="integrations-guardrail-mark" aria-hidden="true">
                  ◈
                </div>
                <div>
                  <p className="eyebrow">CONTROL & SECURITY</p>
                  <h2 id="integrations-guardrail-title">
                    No silent connections. No surprise messages.
                  </h2>
                  <p>{data.controlsMessage}</p>
                  <ul>
                    <li>
                      Provider credentials remain server-side and are never
                      stored in the browser.
                    </li>
                    <li>
                      WhatsApp requires guest opt-in, approved templates and
                      verified webhook handling.
                    </li>
                    <li>
                      Calendar events are projections only. The hotel database
                      remains the source of truth.
                    </li>
                    <li>
                      Every connection change will require owner or manager
                      access with recent two-factor verification.
                    </li>
                  </ul>
                </div>
              </section>
            </>
          ) : null}
          <footer className="staff-footer">
            <span>Eastern Palace Hotel · Private management workspace</span>
            <span>Provider activation remains approval-gated</span>
          </footer>
        </section>
      </div>
    </main>
  );
}
