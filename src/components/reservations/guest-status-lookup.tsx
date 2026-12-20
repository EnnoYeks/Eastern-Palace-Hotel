"use client";

import { useEffect, useState } from "react";

type GuestStatus = {
  reference: string;
  status: string;
  checkIn: string;
  checkOut: string;
};

const statusCopy: Record<string, { label: string; description: string }> = {
  pending: {
    label: "Under review",
    description:
      "Your request has been received and is awaiting review by the hotel.",
  },
  confirmed: {
    label: "Confirmed",
    description: "The hotel has confirmed this reservation request.",
  },
  declined: {
    label: "Not available",
    description:
      "The requested arrangement was not confirmed. Contact the hotel using an approved channel if one has been provided.",
  },
  cancelled: {
    label: "Cancelled",
    description: "This request has been marked as cancelled by the hotel.",
  },
  expired: {
    label: "Expired",
    description:
      "This request is no longer active. Submit a new request if you still need accommodation.",
  },
  completed: {
    label: "Completed",
    description:
      "The stay associated with this request has been marked as completed.",
  },
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-UG", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function GuestStatusLookup() {
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading",
  );
  const [status, setStatus] = useState<GuestStatus | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    if (!token) {
      queueMicrotask(() => setState("missing"));
      return;
    }

    const controller = new AbortController();
    async function loadStatus() {
      try {
        const response = await fetch("/api/reservations/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as GuestStatus & {
          error?: string;
        };
        if (!response.ok) {
          setMessage(result.error || "This status link could not be verified.");
          setState("error");
          return;
        }
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
        setStatus(result);
        setState("ready");
      } catch {
        if (!controller.signal.aborted) {
          setMessage(
            "Guest status could not be reached. Check your connection and open your private status link again.",
          );
          setState("error");
        }
      }
    }

    void loadStatus();
    return () => controller.abort();
  }, []);

  if (state === "loading") {
    return (
      <div className="ui-surface p-6 sm:p-9" role="status" aria-live="polite">
        <p className="eyebrow">Private guest status</p>
        <p className="mt-4 text-sm text-[var(--muted)]">
          Verifying your private status link…
        </p>
      </div>
    );
  }

  if (state === "missing") {
    return (
      <div className="ui-surface p-6 sm:p-9">
        <p className="eyebrow">Private guest status</p>
        <h2 className="mt-4 text-2xl font-light text-white">
          Open your private status link.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
          To protect your details, request status is available only through the
          private link shown after you submit an accommodation request. Reopen
          that link from the confirmation message you saved.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          {window.location.hash.includes("token=") ? (
            <button
              className="ui-button ui-button-secondary"
              onClick={() => window.location.reload()}
              type="button"
            >
              Try status check again
            </button>
          ) : null}
          <a className="ui-button ui-button-secondary" href="/accommodation">
            Return to accommodation
          </a>
        </div>
      </div>
    );
  }

  if (state === "error" || !status) {
    return (
      <div className="ui-surface p-6 sm:p-9" role="alert">
        <p className="eyebrow">Status unavailable</p>
        <h2 className="mt-4 text-2xl font-light text-white">
          We could not verify this link.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
          {message}
        </p>
        <a className="ui-button ui-button-secondary mt-7" href="/accommodation">
          Return to accommodation
        </a>
      </div>
    );
  }

  const current = statusCopy[status.status] ?? {
    label: "Status update",
    description: "The hotel has updated the status of this request.",
  };

  return (
    <section
      className="ui-surface p-6 sm:p-9"
      aria-labelledby="guest-status-title"
    >
      <p className="eyebrow">Private guest status</p>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            className="text-3xl font-light tracking-tight text-white"
            id="guest-status-title"
          >
            {current.label}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
            {current.description}
          </p>
        </div>
        <span className="status-pill">{current.label}</span>
      </div>
      <div className="mt-8 grid gap-5 border-y border-[var(--line)] py-6 sm:grid-cols-3">
        <div>
          <p className="eyebrow">Reference</p>
          <p className="mt-2 font-mono text-lg text-white">
            {status.reference}
          </p>
        </div>
        <div>
          <p className="eyebrow">Check-in</p>
          <p className="mt-2 text-sm text-white">
            {formatDate(status.checkIn)}
          </p>
        </div>
        <div>
          <p className="eyebrow">Check-out</p>
          <p className="mt-2 text-sm text-white">
            {formatDate(status.checkOut)}
          </p>
        </div>
      </div>
      {status.status === "pending" ? (
        <p className="mt-6 text-xs leading-6 text-[var(--muted)]">
          Your request does not reserve a room. Please wait for the hotel to
          contact you before making travel or payment arrangements.
        </p>
      ) : null}
    </section>
  );
}
