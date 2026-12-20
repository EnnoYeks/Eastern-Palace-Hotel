import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z
  .object({
    decision: z.enum(["accept", "decline", "alternative"]),
    roomId: z.string().uuid().optional(),
    note: z.string().trim().max(1000).optional(),
    alternativeOffer: z
      .object({
        message: z.string().trim().min(10).max(500),
      })
      .optional(),
  })
  .superRefine((value, context) => {
    if (value.decision === "accept" && !value.roomId) {
      context.addIssue({
        code: "custom",
        path: ["roomId"],
        message: "Choose an available physical room before confirming.",
      });
    }
    if (value.decision !== "accept" && value.roomId) {
      context.addIssue({
        code: "custom",
        path: ["roomId"],
        message: "A room can only be assigned when confirming.",
      });
    }
    if (value.decision === "alternative" && !value.alternativeOffer) {
      context.addIssue({
        code: "custom",
        path: ["alternativeOffer"],
        message: "Add the alternative message for the guest.",
      });
    }
    if (value.decision !== "alternative" && value.alternativeOffer) {
      context.addIssue({
        code: "custom",
        path: ["alternativeOffer"],
        message:
          "Alternative details are only valid for an alternative decision.",
      });
    }
  });

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reservationId: string }> },
) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;

  if (!hasSameOrigin(request)) {
    return jsonError("Request origin is not allowed.", 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }

  const idempotencyKey = request.headers.get("idempotency-key") || "";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    return jsonError("A valid idempotency key is required.", 400);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 4_096) {
    return jsonError("Request body is too large.", 413);
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 4_096) {
      return jsonError("Request body is too large.", 413);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }

  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Check the decision details and try again.",
        fields: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { reservationId } = await context.params;
  const idParsed = z.string().uuid().safeParse(reservationId);
  if (!idParsed.success) return jsonError("Reservation not found.", 404);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return jsonError("Staff decisions are not configured.", 503);
  }

  const requestHash = createHash("sha256")
    .update(
      JSON.stringify({
        propertyId: auth.staff.propertyId,
        reservationId,
        actorId: auth.staff.userId,
        ...parsed.data,
      }),
    )
    .digest("hex");
  const idempotencyHash = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex");

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/process_staff_reservation_decision`,
      {
        method: "POST",
        headers: {
          ...serviceHeaders(serviceKey),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_reservation_id: reservationId,
          p_actor_user_id: auth.staff.userId,
          p_decision: parsed.data.decision,
          p_room_id: parsed.data.roomId || null,
          p_note: parsed.data.note || null,
          p_alternative: parsed.data.alternativeOffer || null,
          p_idempotency_hash: idempotencyHash,
          p_request_hash: requestHash,
          p_idempotency_expires_at: new Date(
            Date.now() + 24 * 60 * 60 * 1000,
          ).toISOString(),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!response.ok) return jsonError("The decision could not be saved.", 503);

    const result = (await response.json()) as {
      error?: string;
      reservationId?: string;
      status?: string;
      decision?: string;
    };

    if (result.error === "forbidden") {
      return jsonError(
        "You do not have permission to process this request.",
        403,
      );
    }
    if (result.error === "not_found") {
      return jsonError("Reservation not found.", 404);
    }
    if (result.error === "already_processed") {
      return jsonError("This request has already been processed.", 409);
    }
    if (
      result.error === "room_unavailable" ||
      result.error === "room_conflict"
    ) {
      return jsonError(
        "That room is no longer available for these dates. Refresh the inbox and choose another.",
        409,
      );
    }
    if (result.error === "idempotency_key_reused") {
      return jsonError(
        "This action key was already used for different details.",
        409,
      );
    }
    if (result.error === "request_in_progress") {
      return jsonError(
        "This decision is still processing. Retry with the same key.",
        409,
      );
    }
    if (result.error || !result.reservationId) {
      return jsonError("The decision could not be saved.", 503);
    }

    return NextResponse.json(
      { decision: result, message: "Reservation request updated." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return jsonError("Staff decisions are temporarily unavailable.", 503);
  }
}
