import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "eph_google_oauth_state";
const VERIFIER_COOKIE = "eph_google_oauth_verifier";
const CALLBACK_PATH = "/api/admin/integrations/google/callback";
const GOOGLE_SCOPE = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events.owned",
].join(" ");

function unavailable(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return unavailable("Request origin is not allowed.", 403);
  }

  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;

  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return unavailable(
      "Only hotel owners and managers can connect Google Calendar.",
      403,
    );
  }

  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  const encryptionKey = process.env.INTEGRATION_ENCRYPTION_KEY;
  if (
    !clientId ||
    !process.env.GOOGLE_CALENDAR_CLIENT_SECRET ||
    !redirectUri ||
    !encryptionKey
  ) {
    return unavailable(
      "Google Calendar connection is not configured or approved.",
      503,
    );
  }

  let callbackUrl: URL;
  try {
    callbackUrl = new URL(redirectUri);
  } catch {
    return unavailable(
      "Google Calendar redirect configuration is invalid.",
      503,
    );
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    return unavailable("The management site URL is not configured.", 503);
  }
  let site: URL;
  try {
    site = new URL(siteUrl);
  } catch {
    return unavailable("The management site URL is invalid.", 503);
  }
  if (
    callbackUrl.origin !== site.origin ||
    callbackUrl.pathname !== CALLBACK_PATH ||
    callbackUrl.search ||
    callbackUrl.hash
  ) {
    return unavailable(
      "Google Calendar redirect URI does not match the registered callback.",
      503,
    );
  }
  if (
    callbackUrl.protocol !== "https:" &&
    !(
      process.env.NODE_ENV === "development" &&
      callbackUrl.hostname === "localhost"
    )
  ) {
    return unavailable("Google Calendar redirect must use HTTPS.", 503);
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  const authorizationUrl = new URL(
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl.toString(),
    response_type: "code",
    scope: GOOGLE_SCOPE,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "consent",
  }).toString();

  const response = NextResponse.json(
    { authorizationUrl: authorizationUrl.toString() },
    { headers: { "Cache-Control": "no-store" } },
  );
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax" as const,
    path: CALLBACK_PATH,
    maxAge: 600,
  };
  response.cookies.set(STATE_COOKIE, state, cookieOptions);
  response.cookies.set(VERIFIER_COOKIE, verifier, cookieOptions);
  return response;
}
