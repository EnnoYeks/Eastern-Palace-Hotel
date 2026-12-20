"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Template = {
  id: string;
  template_name: string;
  language_code: string;
  category: "utility" | "authentication" | "marketing";
  purpose: string;
  parameter_count: number;
  status: "pending_review" | "approved" | "rejected" | "paused";
  verified_at: string | null;
};

const initialForm = {
  templateName: "",
  languageCode: "en_US",
  category: "utility" as const,
  purpose: "",
  parameterCount: "0",
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(payload.error || "The template registry is unavailable.");
  return payload;
}

function statusLabel(status: Template["status"]) {
  switch (status) {
    case "pending_review":
      return "Pending Meta verification";
    case "approved":
      return "Verified by Meta";
    case "rejected":
      return "Rejected by Meta";
    case "paused":
      return "Paused";
  }
}

export function WhatsAppTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [role, setRole] = useState<"owner" | "manager" | "reception" | "staff">(
    "staff",
  );
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await requestJson<{
        templates: Template[];
        role?: "owner" | "manager" | "reception" | "staff";
      }>("/api/admin/whatsapp/templates");
      setTemplates(result.templates);
      setRole(result.role || "staff");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not load templates.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestJson("/api/admin/whatsapp/templates", {
        method: "POST",
        body: JSON.stringify({
          templateName: form.templateName.trim(),
          languageCode: form.languageCode.trim(),
          category: form.category,
          purpose: form.purpose.trim(),
          parameterCount: Number(form.parameterCount),
        }),
      });
      setForm(initialForm);
      setNotice(
        "Template details saved as pending review. This does not submit or approve a template in Meta.",
      );
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Template details could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function syncFromMeta() {
    setSyncing(true);
    setError("");
    setNotice("");
    try {
      const result = await requestJson<{ synced: number }>(
        "/api/admin/integrations/whatsapp/templates/sync",
        { method: "POST", body: "{}" },
      );
      setNotice(
        "Verified Meta status for " +
          result.synced +
          " registered template records.",
      );
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Meta template status sync failed.",
      );
    } finally {
      setSyncing(false);
    }
  }

  return (
    <main className="page-shell wa-templates-page">
      <div className="wa-templates-wrap">
        <header className="wa-templates-header">
          <div>
            <p className="eyebrow">WHATSAPP BUSINESS PLATFORM</p>
            <h1>Message templates</h1>
            <p>
              Keep an inventory of approved message formats before any automated
              guest messaging is enabled.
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
              href="/admin/whatsapp/consent"
            >
              Consent capture
            </Link>
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/integrations"
            >
              Integrations
            </Link>
          </nav>
        </header>

        <section
          className="wa-template-notice"
          aria-label="Template approval policy"
        >
          <strong>Registration is not approval.</strong>
          <p>
            These entries are internal records only. Meta approval must be
            verified through the connected business account before a template
            can ever be used to send a message. Outbound messaging remains
            disabled.
          </p>
        </section>

        <div className="wa-template-layout">
          {role === "owner" || role === "manager" ? (
            <section className="ui-surface wa-template-form">
              <div className="wa-section-heading">
                <div>
                  <p className="eyebrow">OWNER / MANAGER</p>
                  <h2>Register template details</h2>
                </div>
              </div>
              <form onSubmit={submit}>
                <label className="ui-label" htmlFor="wa-template-name">
                  Meta template name
                </label>
                <input
                  className="ui-input"
                  id="wa-template-name"
                  name="templateName"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={512}
                  pattern="[a-z][a-z0-9_]+"
                  value={form.templateName}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      templateName: event.target.value,
                    }))
                  }
                  placeholder="reservation_confirmed"
                />
                <label className="ui-label" htmlFor="wa-template-language">
                  Language code
                </label>
                <input
                  className="ui-input"
                  id="wa-template-language"
                  name="languageCode"
                  required
                  pattern="[a-z]{2,3}(_[A-Z]{2})?"
                  value={form.languageCode}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      languageCode: event.target.value,
                    }))
                  }
                />
                <label className="ui-label" htmlFor="wa-template-category">
                  Meta category
                </label>
                <select
                  className="ui-input"
                  id="wa-template-category"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      category: event.target.value as typeof current.category,
                    }))
                  }
                >
                  <option value="utility">Utility</option>
                  <option value="authentication">Authentication</option>
                  <option value="marketing">Marketing</option>
                </select>
                <label className="ui-label" htmlFor="wa-template-purpose">
                  Internal purpose
                </label>
                <textarea
                  className="ui-input"
                  id="wa-template-purpose"
                  required
                  minLength={3}
                  maxLength={240}
                  rows={3}
                  value={form.purpose}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      purpose: event.target.value,
                    }))
                  }
                  placeholder="Describe what this template is intended to communicate."
                />
                <label className="ui-label" htmlFor="wa-template-parameters">
                  Number of body parameters
                </label>
                <input
                  className="ui-input"
                  id="wa-template-parameters"
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={form.parameterCount}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      parameterCount: event.target.value,
                    }))
                  }
                />
                <button
                  className="ui-button ui-button-primary"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? "Saving…" : "Save as pending review"}
                </button>
              </form>
              {notice ? (
                <p className="wa-template-success" role="status">
                  {notice}
                </p>
              ) : null}
              {error ? (
                <p className="wa-template-error" role="alert">
                  {error}
                </p>
              ) : null}
            </section>
          ) : (
            <section
              className="ui-surface wa-template-form"
              aria-label="Template registration permissions"
            >
              <strong>Template registration is restricted</strong>
              <p className="wa-muted">
                Only hotel owners and managers can register template records.
                You can still review the property template inventory.
              </p>
            </section>
          )}

          <section
            className="ui-surface wa-template-list"
            aria-labelledby="wa-template-list-title"
          >
            <div className="wa-section-heading">
              <div>
                <p className="eyebrow">PROPERTY REGISTRY</p>
                <h2 id="wa-template-list-title">Registered templates</h2>
              </div>
              {role === "owner" || role === "manager" ? (
                <button
                  className="ui-button ui-button-secondary"
                  type="button"
                  onClick={() => void syncFromMeta()}
                  disabled={syncing || loading}
                >
                  {syncing ? "Checking Meta…" : "Sync status from Meta"}
                </button>
              ) : null}
              <button
                className="ui-button ui-button-quiet"
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  void load();
                }}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {loading ? (
              <p role="status" className="wa-muted">
                Loading template records…
              </p>
            ) : templates.length === 0 ? (
              <div className="wa-template-empty">
                <strong>No templates registered</strong>
                <p>
                  Add a template record after it has been created in the
                  hotel&apos;s Meta Business account.
                </p>
              </div>
            ) : (
              <ul className="wa-template-records">
                {templates.map((template) => (
                  <li key={template.id}>
                    <div className="wa-template-record-top">
                      <strong>{template.template_name}</strong>
                      <span
                        className={
                          "wa-template-status status-" + template.status
                        }
                      >
                        {statusLabel(template.status)}
                      </span>
                    </div>
                    <p>{template.purpose}</p>
                    <div className="wa-template-meta">
                      <span>{template.language_code}</span>
                      <span>{template.category}</span>
                      <span>{template.parameter_count} parameters</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <footer className="wa-templates-footer">
          Eastern Palace Hotel · Staff access only · No outbound messages
          enabled
        </footer>
      </div>
      <style jsx>{`
        .wa-templates-page {
          min-height: 100vh;
          padding: clamp(1rem, 3vw, 2.5rem);
        }
        .wa-templates-wrap {
          max-width: 76rem;
          margin: 0 auto;
        }
        .wa-templates-header {
          display: flex;
          justify-content: space-between;
          align-items: end;
          gap: 1.5rem;
          margin: 1rem 0 2rem;
        }
        .wa-templates-header h1 {
          font-size: clamp(2rem, 5vw, 3.5rem);
          font-weight: 400;
          letter-spacing: -0.04em;
          margin: 0.4rem 0;
        }
        .wa-templates-header p:not(.eyebrow) {
          max-width: 42rem;
          color: var(--muted);
          margin: 0;
          line-height: 1.6;
        }
        .wa-templates-header nav {
          display: flex;
          gap: 0.6rem;
          flex-wrap: wrap;
        }
        .wa-template-notice {
          padding: 1rem 1.2rem;
          border: 1px solid var(--line-strong);
          border-radius: 0.8rem;
          background: rgb(200 168 121 / 7%);
          margin-bottom: 1.2rem;
        }
        .wa-template-notice strong {
          color: var(--accent);
        }
        .wa-template-notice p {
          color: var(--muted);
          margin: 0.35rem 0 0;
          line-height: 1.6;
        }
        .wa-template-layout {
          display: grid;
          grid-template-columns: minmax(18rem, 0.85fr) minmax(0, 1.15fr);
          gap: 1rem;
          align-items: start;
        }
        .wa-template-form,
        .wa-template-list {
          padding: clamp(1rem, 2vw, 1.5rem);
          border: 1px solid var(--line);
          border-radius: var(--radius-lg);
        }
        .wa-section-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
          margin-bottom: 1.2rem;
        }
        .wa-section-heading h2 {
          font-size: 1.15rem;
          font-weight: 400;
          margin: 0.25rem 0;
        }
        .wa-template-form form {
          display: grid;
          gap: 0.65rem;
        }
        .wa-template-form .ui-input {
          width: 100%;
          min-width: 0;
        }
        .wa-template-form button[type="submit"] {
          margin-top: 0.6rem;
        }
        .wa-template-records {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        .wa-template-records li {
          padding: 1rem 0;
          border-top: 1px solid var(--line);
        }
        .wa-template-record-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 0.8rem;
          flex-wrap: wrap;
        }
        .wa-template-record-top strong {
          overflow-wrap: anywhere;
        }
        .wa-template-records p,
        .wa-template-empty p {
          color: var(--muted);
          font-size: 0.88rem;
          line-height: 1.55;
          margin: 0.5rem 0;
        }
        .wa-template-status {
          font-size: 0.7rem;
          letter-spacing: 0.02em;
          padding: 0.25rem 0.55rem;
          border: 1px solid var(--line-strong);
          border-radius: 999px;
          color: var(--muted);
        }
        .status-pending_review {
          color: var(--accent);
        }
        .status-approved {
          color: var(--foreground);
          border-color: var(--accent);
        }
        .wa-template-meta {
          display: flex;
          gap: 0.9rem;
          flex-wrap: wrap;
          color: var(--muted);
          font-size: 0.75rem;
          text-transform: capitalize;
        }
        .wa-template-empty {
          padding: 2rem 1rem;
          text-align: center;
          color: var(--foreground);
        }
        .wa-muted,
        .wa-templates-footer {
          color: var(--muted);
          font-size: 0.8rem;
        }
        .wa-template-success,
        .wa-template-error {
          padding: 0.8rem;
          border-radius: 0.6rem;
          font-size: 0.85rem;
          line-height: 1.5;
        }
        .wa-template-success {
          border: 1px solid var(--line-strong);
          color: var(--foreground);
        }
        .wa-template-error {
          border: 1px solid var(--color-danger);
          color: var(--color-danger);
        }
        .wa-templates-footer {
          text-align: center;
          padding: 1.5rem;
        }
        @media (max-width: 760px) {
          .wa-templates-header {
            align-items: flex-start;
            flex-direction: column;
          }
          .wa-template-layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </main>
  );
}
