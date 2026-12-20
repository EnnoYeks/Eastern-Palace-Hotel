"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type NoticePayload = { notice: string; version: string };

export function WhatsAppConsentConsole() {
  const [notice, setNotice] = useState<NoticePayload | null>(null);
  const [waId, setWaId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(
          "/api/admin/integrations/whatsapp/consent",
          {
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        const result = (await response
          .json()
          .catch(() => ({}))) as NoticePayload & { error?: string };
        if (!response.ok)
          throw new Error(
            result.error || "The approved notice is unavailable.",
          );
        if (active) setNotice(result);
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "The approved notice is unavailable.",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/integrations/whatsapp/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waId: waId.trim(),
          consentConfirmed: confirmed,
          noticeVersion: notice?.version,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok)
        throw new Error(result.error || "Consent could not be recorded.");
      setWaId("");
      setConfirmed(false);
      setSuccess(
        "The guest&apos;s opt-in has been recorded with the approved notice version.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Consent could not be recorded.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-shell wa-consent-page">
      <div className="wa-consent-wrap">
        <header className="wa-consent-header">
          <div>
            <p className="eyebrow">WHATSAPP BUSINESS · STAFF WORKSPACE</p>
            <h1>Guest consent</h1>
            <p>
              Record a guest&apos;s explicit agreement to receive hotel updates on
              WhatsApp. Do this only after the guest has read the approved
              notice and agreed.
            </p>
          </div>
          <nav aria-label="WhatsApp administration">
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/whatsapp"
            >
              Inbox
            </Link>
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/whatsapp/templates"
            >
              Templates
            </Link>
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/integrations"
            >
              Integrations
            </Link>
          </nav>
        </header>

        {loading ? (
          <p role="status">Loading the hotel-approved notice…</p>
        ) : notice ? (
          <>
            <section
              className="ui-surface wa-consent-notice"
              aria-labelledby="wa-consent-notice-title"
            >
              <p className="eyebrow">APPROVED NOTICE · {notice.version}</p>
              <h2 id="wa-consent-notice-title">Notice shown to the guest</h2>
              <p className="wa-consent-copy">{notice.notice}</p>
            </section>
            <section
              className="ui-surface wa-consent-form-wrap"
              aria-labelledby="wa-consent-form-title"
            >
              <h2 id="wa-consent-form-title">Record explicit opt-in</h2>
              <form onSubmit={submit}>
                <label className="ui-label" htmlFor="wa-consent-number">
                  Guest WhatsApp number
                </label>
                <input
                  className="ui-input"
                  id="wa-consent-number"
                  name="waId"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{7,20}"
                  minLength={7}
                  maxLength={20}
                  required
                  value={waId}
                  onChange={(event) => setWaId(event.target.value)}
                  placeholder="256700000000"
                />
                <p className="wa-consent-hint">
                  Enter country code first, digits only. Do not include a plus
                  sign or spaces.
                </p>
                <label className="wa-consent-check">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  <span>
                    I confirm the guest explicitly agreed to receive WhatsApp
                    updates after reading the notice above.
                  </span>
                </label>
                <button
                  className="ui-button ui-button-primary"
                  type="submit"
                  disabled={
                    saving || !confirmed || !/^[0-9]{7,20}$/.test(waId.trim())
                  }
                >
                  {saving ? "Recording consent…" : "Record guest opt-in"}
                </button>
              </form>
            </section>
          </>
        ) : (
          <section className="ui-surface wa-consent-blocked">
            <h2>Consent capture is not enabled</h2>
            <p>
              The hotel must provide and approve the exact notice wording and
              version before staff can record opt-ins. No wording is generated
              by this tool.
            </p>
          </section>
        )}

        {success ? (
          <p className="wa-consent-success" role="status">
            {success}
          </p>
        ) : null}
        {error ? (
          <p className="wa-consent-error" role="alert">
            {error}
          </p>
        ) : null}
        <footer>
          Eastern Palace Hotel · Staff access only · Consent is recorded with
          the staff member and approved notice version.
        </footer>
      </div>
      <style jsx>{`
        .wa-consent-page {
          min-height: 100vh;
          padding: clamp(1rem, 3vw, 2.5rem);
        }
        .wa-consent-wrap {
          max-width: 60rem;
          margin: 0 auto;
        }
        .wa-consent-header {
          display: flex;
          justify-content: space-between;
          align-items: end;
          gap: 1.5rem;
          margin: 1rem 0 2rem;
        }
        .wa-consent-header h1 {
          font-size: clamp(2rem, 5vw, 3.4rem);
          font-weight: 400;
          letter-spacing: -0.04em;
          margin: 0.35rem 0;
        }
        .wa-consent-header p:not(.eyebrow) {
          max-width: 42rem;
          color: var(--muted);
          line-height: 1.6;
          margin: 0;
        }
        .wa-consent-header nav {
          display: flex;
          flex-wrap: wrap;
          gap: 0.55rem;
        }
        .wa-consent-notice,
        .wa-consent-form-wrap,
        .wa-consent-blocked {
          padding: clamp(1rem, 3vw, 1.6rem);
          border: 1px solid var(--line);
          border-radius: var(--radius-lg);
          margin-bottom: 1rem;
        }
        .wa-consent-notice h2,
        .wa-consent-form-wrap h2,
        .wa-consent-blocked h2 {
          font-size: 1.2rem;
          font-weight: 400;
          margin: 0.4rem 0 1rem;
        }
        .wa-consent-copy {
          color: var(--foreground);
          line-height: 1.75;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .wa-consent-form-wrap form {
          display: grid;
          gap: 0.8rem;
        }
        .wa-consent-form-wrap .ui-input {
          width: 100%;
          max-width: 32rem;
        }
        .wa-consent-hint,
        .wa-consent-blocked p {
          color: var(--muted);
          font-size: 0.85rem;
          line-height: 1.55;
          margin: -0.35rem 0 0.3rem;
        }
        .wa-consent-check {
          display: flex;
          align-items: flex-start;
          gap: 0.7rem;
          max-width: 48rem;
          line-height: 1.55;
        }
        .wa-consent-check input {
          margin-top: 0.25rem;
          min-width: 1rem;
          min-height: 1rem;
          accent-color: var(--accent);
        }
        .wa-consent-success,
        .wa-consent-error {
          padding: 0.85rem 1rem;
          border: 1px solid var(--line-strong);
          border-radius: 0.7rem;
          line-height: 1.5;
        }
        .wa-consent-error {
          color: var(--color-danger);
        }
        footer {
          color: var(--muted);
          font-size: 0.8rem;
          text-align: center;
          padding: 1.5rem 0;
        }
        @media (max-width: 760px) {
          .wa-consent-header {
            align-items: flex-start;
            flex-direction: column;
          }
        }
      `}</style>
    </main>
  );
}
