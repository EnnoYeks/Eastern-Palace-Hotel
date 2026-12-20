"use client";

import Script from "next/script";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";

type RoomType = {
  id: string;
  name: string;
  description: string | null;
  maxGuests: number;
};

type RequestSuccess = {
  reference: string;
  checkIn: string;
  checkOut: string;
  guestStatusPath: string;
};

type FormValues = {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  fullName: string;
  email: string;
  phoneE164: string;
  message: string;
};

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: "light" | "dark" | "auto";
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove?: (widgetId: string) => void;
    };
  }
}

const initialValues: FormValues = {
  roomTypeId: "",
  checkIn: "",
  checkOut: "",
  adults: 1,
  children: 0,
  fullName: "",
  email: "",
  phoneE164: "",
  message: "",
};

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-UG", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function GuestReservationForm({
  turnstileSiteKey,
  privacyNoticeApproved,
}: {
  turnstileSiteKey?: string;
  privacyNoticeApproved: boolean;
}) {
  const formId = useId();
  const turnstileContainer = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const [values, setValues] = useState(initialValues);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [roomTypesState, setRoomTypesState] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const [minimumDate, setMinimumDate] = useState("");
  const [turnstileReady, setTurnstileReady] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [securityError, setSecurityError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<RequestSuccess | null>(null);

  useEffect(() => {
    setMinimumDate(localDateValue());
    if (!privacyNoticeApproved) {
      setRoomTypesState("unavailable");
      return;
    }
    const controller = new AbortController();

    async function loadRoomTypes() {
      try {
        const response = await fetch("/api/reservations/room-types", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Room categories unavailable.");
        const data = (await response.json()) as {
          roomTypes?: RoomType[];
          available?: boolean;
        };
        if (!data.available || !data.roomTypes?.length) {
          setRoomTypesState("unavailable");
          return;
        }
        setRoomTypes(data.roomTypes);
        setRoomTypesState("ready");
      } catch {
        if (!controller.signal.aborted) setRoomTypesState("unavailable");
      }
    }

    void loadRoomTypes();
    return () => controller.abort();
  }, [privacyNoticeApproved]);

  useEffect(() => {
    if (
      !privacyNoticeApproved ||
      !turnstileSiteKey ||
      !turnstileReady ||
      !turnstileContainer.current
    ) {
      return;
    }

    const turnstile = window.turnstile;
    if (!turnstile) {
      setSecurityError(
        "Security verification could not load. Refresh and try again.",
      );
      return;
    }

    widgetId.current = turnstile.render(turnstileContainer.current, {
      sitekey: turnstileSiteKey,
      theme: "dark",
      callback: (token) => {
        setTurnstileToken(token);
        setSecurityError("");
      },
      "expired-callback": () => {
        setTurnstileToken("");
        setSecurityError("Security check expired. Please complete it again.");
      },
      "error-callback": () => {
        setTurnstileToken("");
        setSecurityError("Security verification is unavailable. Please retry.");
      },
    });

    return () => {
      if (widgetId.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    };
  }, [privacyNoticeApproved, turnstileReady, turnstileSiteKey]);

  const selectedRoom = roomTypes.find((room) => room.id === values.roomTypeId);
  const guestCount = values.adults + values.children;
  const dateRangeValid =
    values.checkIn &&
    values.checkOut &&
    values.checkOut > values.checkIn &&
    values.checkIn >= minimumDate;
  const contactValid = Boolean(values.email.trim() || values.phoneE164.trim());
  const formEnabled =
    privacyNoticeApproved &&
    roomTypesState === "ready" &&
    Boolean(turnstileSiteKey) &&
    Boolean(turnstileToken);

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    idempotencyKey.current = null;
    setFieldError("");
    setSubmitError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setFieldError("");

    if (values.fullName.trim().length < 2) {
      setFieldError("Enter your full name.");
      return;
    }
    if (
      values.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
    ) {
      setFieldError("Enter a valid email address.");
      return;
    }
    if (
      values.phoneE164.trim() &&
      !/^\+[1-9]\d{7,14}$/.test(values.phoneE164.trim())
    ) {
      setFieldError(
        "Enter your phone number with its country code, for example +256…",
      );
      return;
    }
    if (!dateRangeValid) {
      setFieldError("Choose a valid check-in and check-out date.");
      return;
    }
    const nights =
      (Date.parse(values.checkOut + "T00:00:00.000Z") -
        Date.parse(values.checkIn + "T00:00:00.000Z")) /
      86_400_000;
    if (nights > 365) {
      setFieldError("Choose a stay of no more than 365 nights.");
      return;
    }
    if (!selectedRoom) {
      setFieldError("Choose an available room category.");
      return;
    }
    if (guestCount > selectedRoom.maxGuests) {
      setFieldError(
        "This category accepts up to " + selectedRoom.maxGuests + " guests.",
      );
      return;
    }
    if (!contactValid) {
      setFieldError(
        "Add an email address or a phone number so the hotel can respond.",
      );
      return;
    }
    if (!turnstileToken) {
      setFieldError("Complete the security check before sending your request.");
      return;
    }

    idempotencyKey.current ??= crypto.randomUUID();
    setSubmitting(true);

    try {
      const response = await fetch("/api/reservations/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey.current,
        },
        body: JSON.stringify({ ...values, turnstileToken }),
      });
      const result = (await response.json()) as {
        error?: string;
        message?: string;
        reference?: string;
        checkIn?: string;
        checkOut?: string;
        guestStatusPath?: string;
      };

      if (!response.ok || !result.reference || !result.guestStatusPath) {
        setSubmitError(
          result.error || "Your request could not be sent. Please try again.",
        );
        if (
          response.status === 400 &&
          result.error?.toLowerCase().includes("security")
        ) {
          setTurnstileToken("");
          if (widgetId.current) window.turnstile?.reset(widgetId.current);
        }
        return;
      }

      setSuccess({
        reference: result.reference,
        checkIn: result.checkIn ?? values.checkIn,
        checkOut: result.checkOut ?? values.checkOut,
        guestStatusPath: result.guestStatusPath,
      });
      setValues(initialValues);
      idempotencyKey.current = null;
    } catch {
      setSubmitError(
        "We could not reach the reservation service. Your details are still here; retry when your connection is stable.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <section
        aria-labelledby={`${formId}-success-title`}
        className="reservation-success ui-surface p-6 sm:p-9"
        role="status"
      >
        <p className="eyebrow">Your request has been received</p>
        <h2
          className="mt-4 text-3xl font-light tracking-tight sm:text-4xl"
          id={`${formId}-success-title`}
        >
          Thank you. The next step is with the hotel.
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--muted)]">
          This is a request for review, not a confirmed booking. The hotel must
          check the details and contact you before anything is confirmed.
        </p>
        <div className="mt-8 grid gap-5 border-y border-[var(--line)] py-6 sm:grid-cols-3">
          <div>
            <p className="eyebrow">Reference</p>
            <p className="mt-2 font-mono text-lg text-white">
              {success.reference}
            </p>
          </div>
          <div>
            <p className="eyebrow">Check-in</p>
            <p className="mt-2 text-sm text-white">
              {formatDate(success.checkIn)}
            </p>
          </div>
          <div>
            <p className="eyebrow">Check-out</p>
            <p className="mt-2 text-sm text-white">
              {formatDate(success.checkOut)}
            </p>
          </div>
        </div>
        <a
          className="ui-button ui-button-primary mt-8"
          href={success.guestStatusPath}
        >
          View request status <span aria-hidden="true">↗</span>
        </a>
        <p className="mt-4 text-xs leading-6 text-[var(--muted)]">
          Keep your private status link safe. Anyone with the link may be able
          to view the limited status details for this request.
        </p>
      </section>
    );
  }

  return (
    <section className="reservation-form-shell">
      {turnstileSiteKey && privacyNoticeApproved ? (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={() => setTurnstileReady(true)}
          onError={() =>
            setSecurityError(
              "Security verification could not load. Refresh and try again.",
            )
          }
        />
      ) : null}

      <div className="mb-8 flex flex-col gap-4 border-b border-[var(--line)] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Accommodation request</p>
          <h2 className="mt-3 text-3xl font-light tracking-tight sm:text-4xl">
            Tell us about your stay.
          </h2>
        </div>
        <p className="max-w-xs text-xs leading-6 text-[var(--muted)]">
          No payment is taken here. Your request is reviewed by the hotel before
          any booking can be confirmed.
        </p>
      </div>

      {!privacyNoticeApproved ? (
        <div className="ui-notice ui-notice-warning max-w-none" role="status">
          <p className="ui-notice-title">Guest privacy approval is pending</p>
          <p className="ui-notice-content">
            The hotel must approve its guest privacy notice before this form can
            collect personal information.
          </p>
        </div>
      ) : null}
      {roomTypesState === "loading" ? (
        <p className="text-sm text-[var(--muted)]" role="status">
          Checking which room categories are accepting requests…
        </p>
      ) : null}
      {roomTypesState === "unavailable" && privacyNoticeApproved ? (
        <div className="ui-notice ui-notice-warning max-w-none" role="status">
          <p className="ui-notice-title">Online requests are not open yet</p>
          <p className="ui-notice-content">
            Room categories and secure request settings have not been activated.
            No request will be collected until the hotel completes setup.
          </p>
        </div>
      ) : null}
      {!turnstileSiteKey ? (
        <p className="mt-4 text-xs leading-6 text-[var(--muted)]">
          Secure request submission is awaiting configuration. This form will
          become available after the hotel approves and activates the service.
        </p>
      ) : null}

      <form className="mt-8 space-y-9" onSubmit={handleSubmit} noValidate>
        <fieldset
          disabled={
            !privacyNoticeApproved ||
            roomTypesState !== "ready" ||
            !turnstileSiteKey ||
            submitting
          }
          className="space-y-9"
        >
          <legend className="sr-only">
            Your accommodation request details
          </legend>

          <div>
            <p className="form-step-label">
              <span>01</span> Your stay
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="ui-field sm:col-span-2">
                <span className="ui-label">Room category</span>
                <select
                  className="ui-input"
                  value={values.roomTypeId}
                  onChange={(event) => update("roomTypeId", event.target.value)}
                  required
                >
                  <option value="">Select a category</option>
                  {roomTypes.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name} · up to {room.maxGuests} guests
                    </option>
                  ))}
                </select>
                {selectedRoom?.description ? (
                  <span className="ui-field-hint">
                    {selectedRoom.description}
                  </span>
                ) : null}
              </label>
              <label className="ui-field">
                <span className="ui-label">Check-in</span>
                <input
                  className="ui-input"
                  type="date"
                  min={minimumDate}
                  value={values.checkIn}
                  onChange={(event) => update("checkIn", event.target.value)}
                  required
                />
              </label>
              <label className="ui-field">
                <span className="ui-label">Check-out</span>
                <input
                  className="ui-input"
                  type="date"
                  min={values.checkIn || minimumDate}
                  value={values.checkOut}
                  onChange={(event) => update("checkOut", event.target.value)}
                  required
                />
              </label>
            </div>
          </div>

          <div>
            <p className="form-step-label">
              <span>02</span> Guests
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="ui-field">
                <span className="ui-label">Adults</span>
                <select
                  className="ui-input"
                  value={values.adults}
                  onChange={(event) =>
                    update("adults", Number(event.target.value))
                  }
                >
                  {Array.from({ length: 10 }, (_, index) => index + 1).map(
                    (count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="ui-field">
                <span className="ui-label">Children</span>
                <select
                  className="ui-input"
                  value={values.children}
                  onChange={(event) =>
                    update("children", Number(event.target.value))
                  }
                >
                  {Array.from({ length: 7 }, (_, index) => index).map(
                    (count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </div>
            {selectedRoom ? (
              <p className="ui-field-hint mt-3">
                {guestCount} of {selectedRoom.maxGuests} guest places selected
                for this category.
              </p>
            ) : null}
          </div>

          <div>
            <p className="form-step-label">
              <span>03</span> Your details
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="ui-field sm:col-span-2">
                <span className="ui-label">Full name</span>
                <input
                  autoComplete="name"
                  className="ui-input"
                  maxLength={120}
                  minLength={2}
                  value={values.fullName}
                  onChange={(event) => update("fullName", event.target.value)}
                  required
                />
              </label>
              <label className="ui-field">
                <span className="ui-label">
                  Email address{" "}
                  <span className="font-normal text-[var(--muted)]">
                    (optional)
                  </span>
                </span>
                <input
                  autoComplete="email"
                  className="ui-input"
                  type="email"
                  maxLength={254}
                  value={values.email}
                  onChange={(event) => update("email", event.target.value)}
                />
              </label>
              <label className="ui-field">
                <span className="ui-label">
                  Phone number{" "}
                  <span className="font-normal text-[var(--muted)]">
                    (optional)
                  </span>
                </span>
                <input
                  autoComplete="tel"
                  className="ui-input"
                  type="tel"
                  inputMode="tel"
                  placeholder="+256…"
                  value={values.phoneE164}
                  onChange={(event) => update("phoneE164", event.target.value)}
                />
              </label>
              <p className="ui-field-hint sm:col-span-2">
                Provide at least one contact method. Phone numbers should
                include the country code, for example +256.
              </p>
              <label className="ui-field sm:col-span-2">
                <span className="ui-label">
                  Anything else we should know?{" "}
                  <span className="font-normal text-[var(--muted)]">
                    (optional)
                  </span>
                </span>
                <textarea
                  className="ui-input min-h-28 resize-y"
                  maxLength={1000}
                  value={values.message}
                  onChange={(event) => update("message", event.target.value)}
                />
                <span className="ui-field-hint">
                  Do not include payment details or identity-document numbers.
                </span>
              </label>
            </div>
          </div>

          <div>
            <p className="form-step-label">
              <span>04</span> Security check
            </p>
            <div className="mt-5">
              <div ref={turnstileContainer} />
              {securityError ? (
                <p className="ui-field-error mt-2" role="alert">
                  {securityError}
                </p>
              ) : null}
            </div>
          </div>
        </fieldset>

        {fieldError || submitError ? (
          <p className="ui-field-error" role="alert">
            {fieldError || submitError}
          </p>
        ) : null}
        <div className="border-t border-[var(--line)] pt-6">
          <p className="mb-5 max-w-2xl text-xs leading-6 text-[var(--muted)]">
            By sending this request, you ask the hotel to contact you about the
            dates and room category selected. This does not confirm
            availability, reserve a room or create a payment obligation.
          </p>
          <Button type="submit" disabled={!formEnabled || submitting}>
            {submitting ? "Sending request…" : "Send accommodation request"}
            <span aria-hidden="true">↗</span>
          </Button>
          <p className="mt-3 text-xs text-[var(--muted)]">
            Your details are used only to respond to this request. See our{" "}
            <a
              className="text-[var(--accent-strong)] underline underline-offset-4"
              href="/privacy"
            >
              privacy information
            </a>
            .
          </p>
        </div>
      </form>
    </section>
  );
}
