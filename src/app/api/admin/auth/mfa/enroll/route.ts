import { NextResponse } from "next/server";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";
import { accessTokenFromRequest } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return fail("Request origin is not allowed.", 403);
  const auth = await requireStaff(request, { allowAal1: true });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return fail("Two-factor enrollment is not required for this role.", 403);
  }

  const token = accessTokenFromRequest(request);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !base || !anon)
    return fail("Authentication is not configured.", 503);

  try {
    const response = await fetch(base + "/auth/v1/factors", {
      method: "POST",
      headers: {
        apikey: anon,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        factor_type: "totp",
        friendly_name: "Eastern Palace staff authenticator",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const result = (await response.json()) as {
      id?: string;
      totp?: { qr_code?: string; secret?: string; uri?: string };
    };
    if (!response.ok || !result.id || !result.totp?.qr_code) {
      return fail("Authenticator setup could not be started.", 503);
    }
    return NextResponse.json(
      {
        factorId: result.id,
        qrCode: result.totp.qr_code,
        secret: result.totp.secret,
      },
      { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
    );
  } catch {
    return fail("Authenticator setup is temporarily unavailable.", 503);
  }
}
