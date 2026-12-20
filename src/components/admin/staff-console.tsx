"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { FormEvent } from "react";

type Role = "owner" | "manager" | "reception";
type Step = "checking" | "sign-in" | "mfa" | "enroll" | "inbox";
type Status =
  | "pending"
  | "confirmed"
  | "not_available"
  | "cancelled"
  | "expired"
  | "completed"
  | "all";

type Guest = {
  full_name?: string | null;
  email?: string | null;
  phone_e164?: string | null;
};
type RoomType = { name?: string | null };
type Reservation = {
  id: string;
  public_reference: string;
  status: string;
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  created_at: string;
  guest_message?: string | null;
  guests?: Guest | Guest[] | null;
  room_types?: RoomType | RoomType[] | null;
};
type Room = { id: string; room_code: string };

const filters: Array<{ value: Status; label: string }> = [
  { value: "pending", label: "New requests" },
  { value: "confirmed", label: "Confirmed" },
  { value: "not_available", label: "Declined" },
  { value: "all", label: "All requests" },
];

function first<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value || undefined;
}

function formatDate(value: string) {
  const date = new Date(value + "T12:00:00");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-UG", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-UG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    headers,
  });
  const result = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(result.error || "Something went wrong. Please try again.");
  return result;
}

export function StaffConsole() {
  const [step, setStep] = useState<Step>("checking");
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [status, setStatus] = useState<Status>("pending");
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [alternative, setAlternative] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const visibleReservations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return reservations;
    return reservations.filter((item) => {
      const guest = first(item.guests);
      return [
        item.public_reference,
        guest?.full_name,
        guest?.email,
        guest?.phone_e164,
      ].some((value) => value?.toLowerCase().includes(query));
    });
  }, [reservations, search]);

  const beginMfa = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{
        factorId: string;
        challengeId: string;
      }>("/api/admin/auth/mfa/challenge", { method: "POST", body: "{}" });
      setFactorId(result.factorId);
      setChallengeId(result.challengeId);
      setStep("mfa");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not start verification.",
      );
      setStep("mfa");
    }
  }, []);

  const beginEnrollment = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{
        factorId: string;
        qrCode: string;
        secret?: string;
      }>("/api/admin/auth/mfa/enroll", { method: "POST", body: "{}" });
      setFactorId(result.factorId);
      setQrCode(result.qrCode);
      setSecret(result.secret || "");
      setStep("enroll");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not start authenticator setup.",
      );
      setStep("enroll");
    }
  }, []);

  const loadInbox = useCallback(async (nextStatus: Status = "pending") => {
    setBusy(true);
    setError("");
    try {
      let result: { reservations: Reservation[] };
      try {
        result = await requestJson<{ reservations: Reservation[] }>(
          "/api/admin/reservations?status=" + encodeURIComponent(nextStatus),
        );
      } catch (cause) {
        if (
          !(cause instanceof Error) ||
          !cause.message.toLowerCase().includes("session")
        )
          throw cause;
        await requestJson("/api/admin/auth/refresh", {
          method: "POST",
          body: "{}",
        });
        result = await requestJson<{ reservations: Reservation[] }>(
          "/api/admin/reservations?status=" + encodeURIComponent(nextStatus),
        );
      }
      setReservations(result.reservations || []);
      setStatus(nextStatus);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The inbox could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      let result: {
        authenticated: boolean;
        role?: Role;
        nextStep?: "mfa" | "enroll";
      };
      try {
        result = await requestJson<{
          authenticated: boolean;
          role?: Role;
          nextStep?: "mfa" | "enroll";
        }>("/api/admin/auth/session");
      } catch (cause) {
        if (
          !(cause instanceof Error) ||
          !cause.message.toLowerCase().includes("session")
        )
          throw cause;
        await requestJson("/api/admin/auth/refresh", {
          method: "POST",
          body: "{}",
        });
        result = await requestJson("/api/admin/auth/session");
      }
      if (result.authenticated && result.role) {
        setRole(result.role);
        setStep("inbox");
        await loadInbox("pending");
      } else if (result.nextStep === "mfa") {
        setRole(result.role || null);
        await beginMfa();
      } else if (result.nextStep === "enroll") {
        setRole(result.role || null);
        await beginEnrollment();
      } else {
        setStep("sign-in");
      }
    } catch {
      setStep("sign-in");
    }
  }, [beginEnrollment, beginMfa, loadInbox]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return checkSession();
    });
    return () => {
      active = false;
    };
  }, [checkSession]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await requestJson<{
        role: Role;
        nextStep: "inbox" | "mfa" | "enroll";
      }>("/api/admin/auth/sign-in", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setRole(result.role);
      setPassword("");
      if (result.nextStep === "mfa") await beginMfa();
      else if (result.nextStep === "enroll") await beginEnrollment();
      else {
        setStep("inbox");
        await loadInbox("pending");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await requestJson("/api/admin/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ factorId, challengeId, code }),
      });
      setCode("");
      setStep("inbox");
      await loadInbox("pending");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification failed.");
      if (
        cause instanceof Error &&
        cause.message.toLowerCase().includes("challenge")
      ) {
        await beginMfa();
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const challenge = await requestJson<{ challengeId: string }>(
        "/api/admin/auth/mfa/challenge",
        { method: "POST", body: JSON.stringify({ factorId }) },
      );
      await requestJson("/api/admin/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({
          factorId,
          challengeId: challenge.challengeId,
          code,
        }),
      });
      setCode("");
      setQrCode("");
      setSecret("");
      setStep("inbox");
      await loadInbox("pending");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Authenticator could not be verified.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await requestJson("/api/admin/auth/sign-out", {
        method: "POST",
        body: "{}",
      });
    } finally {
      setReservations([]);
      setRole(null);
      setSelected(null);
      setStep("sign-in");
      setBusy(false);
    }
  }

  async function openDecision(reservation: Reservation) {
    setSelected(reservation);
    setRooms([]);
    setRoomId("");
    setAlternative("");
    setError("");
    if (reservation.status !== "pending") return;
    setBusy(true);
    try {
      const result = await requestJson<{ rooms: Room[] }>(
        "/api/admin/reservations/" + reservation.id + "/rooms",
      );
      setRooms(result.rooms || []);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Room options could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function decide(decision: "accept" | "decline" | "alternative") {
    if (!selected) return;
    if (decision === "accept" && !roomId) {
      setError("Choose an available room before confirming.");
      return;
    }
    if (decision === "alternative" && alternative.trim().length < 10) {
      setError("Write a clear alternative message for the staff follow-up.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestJson(
        "/api/admin/reservations/" + selected.id + "/decision",
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({
            decision,
            ...(decision === "accept" ? { roomId } : {}),
            ...(decision === "alternative"
              ? { alternativeOffer: { message: alternative.trim() } }
              : {}),
          }),
        },
      );
      setNotice(
        decision === "accept"
          ? "Reservation confirmed. The selected room has been assigned."
          : decision === "decline"
            ? "Request declined and recorded."
            : "Alternative recorded for staff follow-up. No guest message was sent.",
      );
      setSelected(null);
      await loadInbox(status);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The decision could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (step === "checking") {
    return (
      <main className="staff-auth-shell">
        <div className="staff-auth-card">
          <div className="staff-mark" aria-hidden="true">
            EP
          </div>
          <p className="eyebrow">Eastern Palace Hotel</p>
          <h1>Preparing your workspace</h1>
          <div className="staff-loading" role="status">
            Checking your secure session…
          </div>
        </div>
      </main>
    );
  }

  if (step === "sign-in") {
    return (
      <main className="staff-auth-shell">
        <Link className="staff-back-link" href="/">
          ← Return to hotel website
        </Link>
        <section
          className="staff-auth-card"
          aria-labelledby="staff-sign-in-title"
        >
          <div className="staff-brand-lockup">
            <div className="staff-mark" aria-hidden="true">
              EP
            </div>
            <div>
              <p className="eyebrow">Eastern Palace Hotel</p>
              <span>Private staff workspace</span>
            </div>
          </div>
          <div className="staff-auth-intro">
            <p className="eyebrow">Welcome back</p>
            <h1 id="staff-sign-in-title">A calmer way to run the day.</h1>
            <p>
              Sign in with the staff account issued to you by hotel management.
            </p>
          </div>
          <form className="staff-form" onSubmit={signIn}>
            <label className="staff-field">
              <span>Staff email</span>
              <input
                autoComplete="username"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@hotel.com"
              />
            </label>
            <label className="staff-field">
              <span>Password</span>
              <input
                autoComplete="current-password"
                type="password"
                required
                maxLength={256}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
              />
            </label>
            {error ? (
              <p className="staff-error" role="alert">
                {error}
              </p>
            ) : null}
            <button
              className="staff-primary-button"
              type="submit"
              disabled={busy}
            >
              {busy ? "Signing in…" : "Continue securely"}
              <span aria-hidden="true">↗</span>
            </button>
          </form>
          <div className="staff-auth-foot">
            <span className="staff-lock" aria-hidden="true">
              ◈
            </span>
            <p>Protected staff access · Two-factor verification for managers</p>
          </div>
        </section>
        <p className="staff-legal">
          Access is limited to authorised hotel staff.
        </p>
      </main>
    );
  }

  if (step === "mfa" || step === "enroll") {
    const enrolling = step === "enroll";
    return (
      <main className="staff-auth-shell">
        <section
          className="staff-auth-card staff-mfa-card"
          aria-labelledby="staff-mfa-title"
        >
          <div className="staff-mark" aria-hidden="true">
            EP
          </div>
          <p className="eyebrow">
            {enrolling ? "Account protection" : "Identity check"}
          </p>
          <h1 id="staff-mfa-title">
            {enrolling ? "Secure your staff account." : "One more step."}
          </h1>
          <p className="staff-auth-copy">
            {enrolling
              ? "Set up an authenticator app before accessing the management workspace. Scan the code, then enter the six-digit code it generates."
              : "Enter the current code from your authenticator app to continue."}
          </p>
          {enrolling && qrCode ? (
            <div className="staff-qr-wrap">
              <img src={qrCode} alt="Authenticator setup QR code" />
            </div>
          ) : null}
          {enrolling && secret ? (
            <details className="staff-secret-details">
              <summary>Can’t scan the code?</summary>
              <code>{secret}</code>
              <p>
                Enter this key manually in your authenticator app. Keep it
                private.
              </p>
            </details>
          ) : null}
          <form
            className="staff-form"
            onSubmit={enrolling ? verifyEnrollment : verifyCode}
          >
            <label className="staff-field">
              <span>Authenticator code</span>
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6,8}"
                maxLength={8}
                required
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 8))
                }
                placeholder="000000"
              />
            </label>
            {error ? (
              <p className="staff-error" role="alert">
                {error}
              </p>
            ) : null}
            <button
              className="staff-primary-button"
              type="submit"
              disabled={busy || code.length < 6}
            >
              {busy
                ? "Verifying…"
                : enrolling
                  ? "Enable protection"
                  : "Verify and continue"}
              <span aria-hidden="true">↗</span>
            </button>
          </form>
          <button className="staff-text-button" type="button" onClick={signOut}>
            Sign out
          </button>
        </section>
      </main>
    );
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
          <span className="staff-role-chip">{role || "Staff"}</span>
          <button
            className="staff-quiet-button"
            type="button"
            onClick={signOut}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="staff-workspace">
        <aside className="staff-sidebar">
          <p className="staff-sidebar-label">WORKSPACE</p>
          <Link
            className="staff-side-link is-active"
            href="/admin"
            aria-current="page"
          >
            <span aria-hidden="true">▤</span> Reservations
          </Link>
          {role === "owner" || role === "manager" ? (
            <Link className="staff-side-link" href="/admin/integrations">
              <span aria-hidden="true">◈</span> Integrations
            </Link>
          ) : null}
          <div className="staff-sidebar-note">
            <span className="staff-live-dot" aria-hidden="true" />
            <div>
              <strong>Secure session</strong>
              <small>Staff access verified</small>
            </div>
          </div>
          <div className="staff-sidebar-footer">
            <p>
              Guest requests are enquiries until a staff member confirms them.
            </p>
          </div>
        </aside>

        <section
          className="staff-main"
          id="reservations"
          aria-labelledby="inbox-title"
        >
          <div className="staff-page-heading">
            <div>
              <p className="eyebrow">Front desk · Reservations</p>
              <h1 id="inbox-title">
                Reservation inbox<span>.</span>
              </h1>
              <p>
                Review incoming requests, check room options and record the next
                step.
              </p>
            </div>
            <button
              className="staff-outline-button"
              type="button"
              onClick={() => loadInbox(status)}
              disabled={busy}
            >
              <span aria-hidden="true">↻</span> Refresh
            </button>
          </div>

          <div className="staff-inbox-toolbar">
            <div
              className="staff-filter-tabs"
              role="group"
              aria-label="Filter reservations"
            >
              {filters.map((filter) => (
                <button
                  key={filter.value}
                  className={status === filter.value ? "is-selected" : ""}
                  type="button"
                  aria-pressed={status === filter.value}
                  onClick={() => {
                    setSelected(null);
                    void loadInbox(filter.value);
                  }}
                >
                  {filter.label}
                </button>
              ))}
            </div>
            <label className="staff-search">
              <span className="sr-only">Search reservations</span>
              <span aria-hidden="true">⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search guest or reference"
              />
            </label>
          </div>

          {notice ? (
            <div className="staff-success" role="status">
              <span aria-hidden="true">✓</span>
              {notice}
              <button
                type="button"
                onClick={() => setNotice("")}
                aria-label="Dismiss message"
              >
                ×
              </button>
            </div>
          ) : null}
          {error ? (
            <div className="staff-error-banner" role="alert">
              {error}
              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          ) : null}

          <div className="staff-content-grid">
            <div className="staff-reservation-list" aria-live="polite">
              <div className="staff-list-heading">
                <div>
                  <strong>{visibleReservations.length}</strong>{" "}
                  <span>
                    {status === "pending"
                      ? "requests awaiting review"
                      : "reservations shown"}
                  </span>
                </div>
                <span className="staff-updated-label">
                  Live data · refresh to update
                </span>
              </div>
              {busy && reservations.length === 0 ? (
                <div className="staff-empty-state">
                  <div className="staff-spinner" />
                  <p>Loading reservation requests…</p>
                </div>
              ) : visibleReservations.length === 0 ? (
                <div className="staff-empty-state">
                  <div className="staff-empty-icon" aria-hidden="true">
                    ✳
                  </div>
                  <h2>
                    {search ? "No matching requests" : "Nothing waiting here."}
                  </h2>
                  <p>
                    {search
                      ? "Try another guest name, email or reference."
                      : "New guest requests will appear in this inbox when the reservation service is configured."}
                  </p>
                </div>
              ) : (
                visibleReservations.map((reservation) => {
                  const guest = first(reservation.guests);
                  const roomType = first(reservation.room_types);
                  return (
                    <button
                      className={
                        "staff-reservation-card " +
                        (selected?.id === reservation.id ? "is-active" : "")
                      }
                      key={reservation.id}
                      type="button"
                      onClick={() => void openDecision(reservation)}
                      aria-pressed={selected?.id === reservation.id}
                    >
                      <div className="staff-card-topline">
                        <span className="staff-reference">
                          {reservation.public_reference}
                        </span>
                        <span
                          className={
                            "staff-status staff-status-" + reservation.status
                          }
                        >
                          {reservation.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <div className="staff-guest-name">
                        {guest?.full_name || "Guest details unavailable"}
                      </div>
                      <div className="staff-card-meta">
                        <span>{roomType?.name || "Room category pending"}</span>
                        <span>
                          {formatDate(reservation.check_in)} –{" "}
                          {formatDate(reservation.check_out)}
                        </span>
                      </div>
                      <div className="staff-card-bottom">
                        <span>
                          {reservation.adults} adult
                          {reservation.adults === 1 ? "" : "s"}
                          {reservation.children
                            ? ", " +
                              reservation.children +
                              " child" +
                              (reservation.children === 1 ? "" : "ren")
                            : ""}
                        </span>
                        <span>
                          Received {formatDateTime(reservation.created_at)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <aside
              className="staff-detail-panel"
              aria-label="Reservation details"
            >
              {selected ? (
                <>
                  <div className="staff-detail-heading">
                    <div>
                      <p className="eyebrow">Request details</p>
                      <h2>{selected.public_reference}</h2>
                    </div>
                    <button
                      type="button"
                      className="staff-close-button"
                      onClick={() => setSelected(null)}
                      aria-label="Close details"
                    >
                      ×
                    </button>
                  </div>
                  <span
                    className={"staff-status staff-status-" + selected.status}
                  >
                    {selected.status.replaceAll("_", " ")}
                  </span>
                  <div className="staff-detail-section">
                    <p className="staff-detail-label">GUEST</p>
                    <strong>
                      {first(selected.guests)?.full_name || "Not provided"}
                    </strong>
                    <span>
                      {first(selected.guests)?.email || "No email provided"}
                    </span>
                    <span>
                      {first(selected.guests)?.phone_e164 ||
                        "No phone provided"}
                    </span>
                  </div>
                  <div className="staff-detail-section">
                    <p className="staff-detail-label">STAY</p>
                    <div className="staff-stay-dates">
                      <div>
                        <small>CHECK IN</small>
                        <strong>{formatDate(selected.check_in)}</strong>
                      </div>
                      <div>
                        <small>CHECK OUT</small>
                        <strong>{formatDate(selected.check_out)}</strong>
                      </div>
                    </div>
                    <span>
                      {first(selected.room_types)?.name ||
                        "Room category not specified"}
                    </span>
                    <span>
                      {selected.adults} adult{selected.adults === 1 ? "" : "s"}{" "}
                      · {selected.children} child
                      {selected.children === 1 ? "" : "ren"}
                    </span>
                  </div>
                  {selected.guest_message ? (
                    <div className="staff-detail-section">
                      <p className="staff-detail-label">GUEST MESSAGE</p>
                      <blockquote className="staff-guest-message">
                        {selected.guest_message}
                      </blockquote>
                    </div>
                  ) : null}
                  {selected.status === "pending" ? (
                    <div className="staff-decision-section">
                      <p className="staff-detail-label">ROOM OPTIONS</p>
                      {rooms.length ? (
                        <label className="staff-field">
                          <span>Choose a physical room</span>
                          <select
                            value={roomId}
                            onChange={(event) => setRoomId(event.target.value)}
                          >
                            <option value="">Select an available room</option>
                            {rooms.map((room) => (
                              <option key={room.id} value={room.id}>
                                {room.room_code}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p className="staff-inline-note">
                          No available room candidates are currently returned.
                          Refresh before making a decision.
                        </p>
                      )}
                      <button
                        className="staff-primary-button"
                        type="button"
                        disabled={busy || !roomId}
                        onClick={() => void decide("accept")}
                      >
                        Confirm reservation <span aria-hidden="true">↗</span>
                      </button>
                      <div className="staff-alternative-box">
                        <label className="staff-field">
                          <span>Alternative for staff follow-up</span>
                          <textarea
                            rows={3}
                            value={alternative}
                            onChange={(event) =>
                              setAlternative(event.target.value)
                            }
                            placeholder="Describe another date or option to discuss with the guest…"
                          />
                        </label>
                        <button
                          className="staff-outline-button staff-full-button"
                          type="button"
                          disabled={busy || alternative.trim().length < 10}
                          onClick={() => void decide("alternative")}
                        >
                          Record alternative
                        </button>
                      </div>
                      <button
                        className="staff-decline-button"
                        type="button"
                        disabled={busy}
                        onClick={() => void decide("decline")}
                      >
                        Decline request
                      </button>
                      <p className="staff-inline-note">
                        Room suggestions are advisory. Availability is checked
                        again when you confirm. Alternative notes are not sent
                        to the guest automatically.
                      </p>
                    </div>
                  ) : (
                    <p className="staff-inline-note">
                      This request has already moved out of the pending queue.
                      The details are read-only here.
                    </p>
                  )}
                </>
              ) : (
                <div className="staff-detail-empty">
                  <div className="staff-detail-emblem" aria-hidden="true">
                    EP
                  </div>
                  <p className="eyebrow">Reservation overview</p>
                  <h2>Details, without the clutter.</h2>
                  <p>
                    Select a request to review guest details, dates and the
                    available staff actions.
                  </p>
                </div>
              )}
            </aside>
          </div>
          <footer className="staff-footer">
            <span>Eastern Palace Hotel · Private staff workspace</span>
            <span>
              Guest requests are not bookings until confirmed by staff.
            </span>
          </footer>
        </section>
      </div>
    </main>
  );
}
