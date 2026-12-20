import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { encryptIntegrationSecrets } from "@/lib/integrations/secret-vault";
import { requireStaff } from "@/lib/staff/auth";
import { readCookie } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "eph_google_oauth_state";
const VERIFIER_COOKIE = "eph_google_oauth_verifier";
const CALLBACK_PATH = "/api/admin/integrations/google/callback";
const REQUIRED_SCOPE =
  "https://www.googleapis.com/auth/calendar.events.owned";

type GoogleTokenResponse = {
  access_token?: unknown;
  refresh_token?: unknown;
  scope?: unknown;
  token_type?: unknown;
  expires_in?: unknown;
};

type GoogleUserInfo = {
  email?: unknown;
  email_verified?: unknown;
};

function clearOauthCookies(response: NextResponse) {
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax" as const,
    path: CALLBACK_PATH,
    maxAge: 0,
  };
  response.cookies.set(STATE_COOKIE, "", cookieOptions);
  response.cookies.set(VERIFIER_COOKIE, "", cookieOptions);
  return response;
}

function redirectToIntegrations(status: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    return clearOauthCookies(
      NextResponse.json(
        { error: "The management site URL is not configured." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      ),
    );
  }
  const target = new URL("/admin/integrations", siteUrl);
  target.searchParams.set("google", status);
  return clearOauthCookies(
    NextResponse.redirect(target, {
      headers: { "Cache-Control": "no-store" },
    }),
  );
}

function safeServiceHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = "Bearer " + key;
  }
  return headers;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const returnedState = url.searchParams.get("state") || "";
  const expectedState = readCookie(request, STATE_COOKIE) || "";
  const verifier = readCookie(request, VERIFIER_COOKIE) || "";
  const stateBuffer = Buffer.from(returnedState);
  const expectedBuffer = Buffer.from(expectedState);
  if (
    !returnedState ||
    !expectedState ||
    stateBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(stateBuffer, expectedBuffer) ||
    !verifier
  ) {
    return redirectToIntegrations("state_invalid");
  }

  if (url.searchParams.has("error")) {
    return redirectToIntegrations("consent_denied");
  }

  const code = url.searchParams.get("code");
  if (!code || code.length > 2048) {
    return redirectToIntegrations("authorization_failed");
  }

  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) {
    return redirectToIntegrations("reauth_required");
  }
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return redirectToIntegrations("forbidden");
  }

  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !clientId ||
    !clientSecret ||
    !redirectUri ||
    !baseUrl ||
    !serviceKey ||
    !process.env.INTEGRATION_ENCRYPTION_KEY
  ) {
    return redirectToIntegrations("setup_incomplete");
  }

  try {
    const tokenResponse = await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: verifier,
        }),
      },
    );
    if (!tokenResponse.ok) {
      return redirectToIntegrations("token_exchange_failed");
    }

    const tokens = (await tokenResponse.json()) as GoogleTokenResponse;
    if (
      typeof tokens.access_token !== "string" ||
      typeof tokens.refresh_token !== "string" ||
      typeof tokens.scope !== "string" ||
      typeof tokens.token_type !== "string" ||
      tokens.token_type.toLowerCase() !== "bearer" ||
      !tokens.scope.split(" ").includes(REQUIRED_SCOPE)
    ) {
      return redirectToIntegrations("required_scope_missing");
    }

    const userResponse = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: "Bearer " + tokens.access_token },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!userResponse.ok) {
      return redirectToIntegrations("account_verification_failed");
    }

    const userInfo = (await userResponse.json()) as GoogleUserInfo;
    if (
      typeof userInfo.email !== "string" ||
      userInfo.email.length > 254 ||
      userInfo.email_verified !== true
    ) {
      return redirectToIntegrations("account_verification_failed");
    }

    const calendarResponse = await fetch(
      "https://www.googleapis.com/calendar/v3/users/me/calendarList/primary",
      {
        headers: { Authorization: "Bearer " + tokens.access_token },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!calendarResponse.ok) {
      return redirectToIntegrations("calendar_access_failed");
    }
    const calendar = (await calendarResponse.json()) as {
      id?: unknown;
      accessRole?: unknown;
    };
    if (
      typeof calendar.id !== "string" ||
      calendar.id.length > 255 ||
      (calendar.accessRole !== "owner" && calendar.accessRole !== "writer")
    ) {
      return redirectToIntegrations("calendar_access_failed");
    }

    const encrypted = encryptIntegrationSecrets(
      auth.staff.propertyId,
      "google_calendar",
      {
        refresh_token: tokens.refresh_token,
        granted_scope: tokens.scope,
      },
    );

    const rpcResponse = await fetch(
      baseUrl + "/rest/v1/rpc/complete_google_calendar_connection",
      {
        method: "POST",
        headers: safeServiceHeaders(serviceKey),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_account_email: userInfo.email,
          p_calendar_id: "primary",
          p_scopes: tokens.scope.split(" "),
          p_ciphertext_base64: encrypted.ciphertextBase64,
          p_iv_base64: encrypted.ivBase64,
          p_auth_tag_base64: encrypted.authTagBase64,
          p_key_version: encrypted.keyVersion,
        }),
      },
    );
    if (!rpcResponse.ok) {
      return redirectToIntegrations("connection_save_failed");
    }

    const saved = (await rpcResponse.json()) as {
      status?: unknown;
      error?: unknown;
    };
    if (saved.status !== "connected" || saved.error) {
      return redirectToIntegrations("connection_save_failed");
    }

    return redirectToIntegrations("connected");
  } catch {
    return redirectToIntegrations("connection_failed");
  }
}
