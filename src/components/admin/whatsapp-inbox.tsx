"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Conversation = {
  id: string;
  wa_id: string;
  profile_name: string | null;
  last_message_at: string | null;
};
type Message = {
  id: string;
  direction: "inbound" | "outbound";
  message_type: string;
  body: string | null;
  provider_timestamp: string;
  delivery_status: string;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(payload.error || "Could not load the WhatsApp inbox.");
  return payload;
}

function time(value: string | null) {
  if (!value) return "No recent activity";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recent activity"
    : new Intl.DateTimeFormat("en-UG", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}

export function WhatsAppInbox() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [error, setError] = useState("");

  const loadConversations = useCallback(async () => {
    try {
      const result = await getJson<{ conversations: Conversation[] }>(
        "/api/admin/whatsapp/conversations",
      );
      setConversations(result.conversations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Inbox unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  const openConversation = useCallback(async (conversation: Conversation) => {
    setSelected(conversation);
    setThreadLoading(true);
    setMessages([]);
    setError("");
    try {
      const result = await getJson<{
        conversation: Conversation;
        messages: Message[];
      }>(
        "/api/admin/whatsapp/conversations?conversationId=" +
          encodeURIComponent(conversation.id),
      );
      setSelected(result.conversation);
      setMessages(result.messages);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Conversation unavailable.",
      );
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  return (
    <main className="page-shell wa-inbox-page">
      <div className="wa-inbox-wrap">
        <header className="wa-inbox-header">
          <div>
            <p className="eyebrow">PRIVATE STAFF WORKSPACE</p>
            <h1>WhatsApp inbox</h1>
            <p>
              Inbound guest messages received through the verified WhatsApp
              webhook.
            </p>
          </div>
          <nav aria-label="WhatsApp administration">
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/whatsapp/consent"
            >
              Record consent
            </Link>
            <Link
              className="ui-button ui-button-secondary"
              href="/admin/integrations"
            >
              Integrations
            </Link>
          </nav>
        </header>
        <div className="wa-inbox-grid">
          <section className="wa-conversation-list" aria-label="Conversations">
            <div className="wa-list-heading">
              <h2>Conversations</h2>
              <button
                className="ui-button ui-button-quiet"
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  void loadConversations();
                }}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
            {loading ? (
              <p className="wa-muted" role="status">
                Loading conversations…
              </p>
            ) : conversations.length === 0 ? (
              <div className="wa-empty">
                <strong>No messages yet</strong>
                <p>
                  New inbound messages will appear here once the hotel webhook
                  is connected and enabled.
                </p>
              </div>
            ) : (
              <ul>
                {conversations.map((conversation) => (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      className={
                        "wa-conversation" +
                        (selected?.id === conversation.id ? " is-selected" : "")
                      }
                      onClick={() => void openConversation(conversation)}
                      aria-pressed={selected?.id === conversation.id}
                    >
                      <span className="wa-avatar" aria-hidden="true">
                        {(conversation.profile_name || conversation.wa_id)
                          .slice(0, 1)
                          .toUpperCase()}
                      </span>
                      <span className="wa-conversation-copy">
                        <strong>
                          {conversation.profile_name || conversation.wa_id}
                        </strong>
                        <small>{conversation.wa_id}</small>
                        <small>{time(conversation.last_message_at)}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="wa-thread" aria-label="Selected conversation">
            {selected ? (
              <>
                <header className="wa-thread-header">
                  <div>
                    <h2>{selected.profile_name || selected.wa_id}</h2>
                    <p>{selected.wa_id}</p>
                  </div>
                  <span>Inbound only</span>
                </header>
                {threadLoading ? (
                  <p className="wa-muted" role="status">
                    Loading messages…
                  </p>
                ) : messages.length === 0 ? (
                  <div className="wa-empty">
                    <strong>No message content</strong>
                    <p>
                      This conversation has no readable messages in the current
                      page.
                    </p>
                  </div>
                ) : (
                  <ol className="wa-message-list">
                    {messages.map((message) => (
                      <li
                        key={message.id}
                        className={
                          message.direction === "outbound"
                            ? "is-outbound"
                            : "is-inbound"
                        }
                      >
                        <p>
                          {message.body ||
                            "[" + message.message_type + " message]"}
                        </p>
                        <time dateTime={message.provider_timestamp}>
                          {time(message.provider_timestamp)}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="wa-thread-note">
                  Sending replies is intentionally unavailable until the hotel
                  approves its WhatsApp templates, guest-consent notice and
                  outbound messaging policy.
                </p>
              </>
            ) : (
              <div className="wa-thread-empty">
                <span aria-hidden="true">◉</span>
                <h2>Select a conversation</h2>
                <p>
                  Choose a guest conversation to review its message history.
                </p>
              </div>
            )}
          </section>
        </div>
        {error ? (
          <p className="wa-error" role="alert">
            {error}
          </p>
        ) : null}
        <footer className="wa-inbox-footer">
          Eastern Palace Hotel · Staff access only · No outbound messages
          enabled
        </footer>
      </div>
      <style jsx>{`
        .wa-inbox-page {
          min-height: 100vh;
          padding: clamp(1rem, 3vw, 2.5rem);
        }
        .wa-inbox-wrap {
          max-width: 76rem;
          margin: 0 auto;
        }
        .wa-inbox-header {
          display: flex;
          justify-content: space-between;
          align-items: end;
          gap: 1rem;
          margin: 1rem 0 2rem;
        }
        .wa-inbox-header h1 {
          font-size: clamp(2rem, 5vw, 3.5rem);
          font-weight: 400;
          letter-spacing: -0.04em;
          margin: 0.4rem 0;
        }
        .wa-inbox-header p:not(.eyebrow) {
          color: var(--muted);
          margin: 0;
        }
        .wa-inbox-grid {
          display: grid;
          grid-template-columns: minmax(16rem, 0.8fr) minmax(0, 1.6fr);
          min-height: 65vh;
          border: 1px solid var(--line);
          border-radius: var(--radius-lg);
          overflow: hidden;
          background: rgb(255 255 255 / 2%);
        }
        .wa-conversation-list {
          border-right: 1px solid var(--line);
          padding: 1rem;
          min-width: 0;
        }
        .wa-list-heading,
        .wa-thread-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
        }
        .wa-list-heading h2,
        .wa-thread-header h2 {
          font-size: 1.05rem;
          margin: 0;
        }
        .wa-conversation-list ul {
          list-style: none;
          padding: 0;
          margin: 1rem 0;
        }
        .wa-conversation {
          display: flex;
          align-items: center;
          gap: 0.8rem;
          width: 100%;
          padding: 0.85rem 0.65rem;
          border: 1px solid transparent;
          border-radius: 0.7rem;
          background: transparent;
          color: var(--foreground);
          text-align: left;
          cursor: pointer;
        }
        .wa-conversation:hover,
        .wa-conversation.is-selected {
          background: rgb(255 255 255 / 5%);
          border-color: var(--line-strong);
        }
        .wa-avatar {
          display: grid;
          place-items: center;
          width: 2.5rem;
          height: 2.5rem;
          flex: 0 0 auto;
          border-radius: 50%;
          background: rgb(200 168 121 / 14%);
          color: var(--accent);
        }
        .wa-conversation-copy {
          display: grid;
          gap: 0.12rem;
          min-width: 0;
        }
        .wa-conversation-copy strong,
        .wa-conversation-copy small {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .wa-conversation-copy small,
        .wa-muted,
        .wa-thread-header p,
        .wa-thread-note,
        .wa-inbox-footer {
          font-size: 0.78rem;
          color: var(--muted);
        }
        .wa-thread {
          display: flex;
          flex-direction: column;
          min-width: 0;
          padding: 1.25rem;
        }
        .wa-thread-header {
          padding-bottom: 1rem;
          border-bottom: 1px solid var(--line);
        }
        .wa-thread-header p {
          margin: 0.2rem 0 0;
        }
        .wa-thread-header > span {
          font-size: 0.7rem;
          color: var(--accent);
          text-transform: uppercase;
          letter-spacing: 0.12em;
        }
        .wa-message-list {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 0.75rem;
          list-style: none;
          padding: 1.25rem 0;
          margin: 0;
        }
        .wa-message-list li {
          max-width: min(80%, 34rem);
          padding: 0.8rem 1rem;
          border: 1px solid var(--line);
          border-radius: 0.8rem;
          background: rgb(255 255 255 / 4%);
        }
        .wa-message-list li.is-outbound {
          align-self: flex-end;
          background: rgb(200 168 121 / 9%);
        }
        .wa-message-list p {
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          margin: 0;
        }
        .wa-message-list time {
          display: block;
          margin-top: 0.45rem;
          font-size: 0.68rem;
          color: var(--muted);
        }
        .wa-empty,
        .wa-thread-empty {
          padding: 2rem 1rem;
          color: var(--muted);
          text-align: center;
        }
        .wa-empty strong {
          color: var(--foreground);
        }
        .wa-thread-empty {
          display: grid;
          place-content: center;
          flex: 1;
        }
        .wa-thread-empty > span {
          font-size: 2rem;
          color: var(--accent);
        }
        .wa-thread-empty h2 {
          margin: 0.6rem 0;
          color: var(--foreground);
          font-weight: 400;
        }
        .wa-thread-note {
          border-top: 1px solid var(--line);
          padding-top: 1rem;
          line-height: 1.6;
        }
        .wa-error {
          color: var(--color-danger);
          padding: 0.8rem 1rem;
          border: 1px solid var(--color-danger);
          border-radius: 0.6rem;
        }
        .wa-inbox-footer {
          padding: 1rem 0;
          text-align: center;
        }
        @media (max-width: 700px) {
          .wa-inbox-header {
            align-items: flex-start;
            flex-direction: column;
          }
          .wa-inbox-grid {
            grid-template-columns: 1fr;
          }
          .wa-conversation-list {
            border-right: 0;
            border-bottom: 1px solid var(--line);
            max-height: 40vh;
            overflow: auto;
          }
          .wa-thread {
            min-height: 50vh;
          }
        }
      `}</style>
    </main>
  );
}
