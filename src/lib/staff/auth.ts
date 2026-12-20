import { NextResponse } from "next/server";
import { accessTokenFromRequest } from "@/lib/staff/session";

export type StaffRole = "owner" | "manager" | "reception";

export type StaffIdentity = {
  userId: string;
  propertyId: string;
  role: StaffRole;
};

type StaffResult =
  | { staff: StaffIdentity; response?: never }
  | { staff?: never; response: NextResponse };

function error(message: string, status: number): NextResponse {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function serviceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = "Bearer " + key;
  }
  return headers;
}

type TokenClaims = {
  aal: string;
  sub: string;
  exp: number;
  amr: { method: string; timestamp: number }[];
};

function readTokenClaims(token: string): TokenClaims | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as {
      aal?: unknown;
      sub?: unknown;
      exp?: unknown;
      amr?: unknown;
    };
    if (
      typeof claims.aal !== "string" ||
      typeof claims.sub !== "string" ||
      typeof claims.exp !== "number"
    ) {
      return null;
    }
    const amr = Array.isArray(claims.amr)
      ? claims.amr.flatMap((item) => {
          if (
            typeof item === "object" &&
            item !== null &&
            "method" in item &&
            "timestamp" in item &&
            typeof item.method === "string" &&
            typeof item.timestamp === "number"
          ) {
            return [{ method: item.method, timestamp: item.timestamp }];
          }
          return [];
        })
      : [];
    return { aal: claims.aal, sub: claims.sub, exp: claims.exp, amr };
  } catch {
    return null;
  }
}

/**
 * Verify the access token with Supabase Auth before trusting its subject or
 * assurance claim. Staff membership is loaded server-side, never from
 * user-editable auth metadata.
 */
export async function requireStaff(
  request: Request,
  options: { allowAal1?: boolean; maxMfaAgeSeconds?: number } = {},
): Promise<StaffResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const propertyId = process.env.RESERVATION_PROPERTY_ID;

  if (!supabaseUrl || !anonKey || !serviceKey || !propertyId) {
    return { response: error("Staff access is not configured.", 503) };
  }

  const accessToken = accessTokenFromRequest(request);
  if (!accessToken) {
    return { response: error("Sign in to continue.", 401) };
  }

  try {
    const userResponse = await fetch(
      supabaseUrl.replace(/\/$/, "") + "/auth/v1/user",
      {
        headers: {
          apikey: anonKey,
          Authorization: "Bearer " + accessToken,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!userResponse.ok) {
      return {
        response: error("Your staff session is invalid or expired.", 401),
      };
    }

    const user = (await userResponse.json()) as { id?: unknown };
    if (typeof user.id !== "string") {
      return { response: error("Your staff session is invalid.", 401) };
    }

    const claims = readTokenClaims(accessToken);
    if (
      !claims ||
      claims.sub !== user.id ||
      claims.exp * 1000 <= Date.now() ||
      (claims.aal !== "aal1" && claims.aal !== "aal2")
    ) {
      return { response: error("Your staff session is invalid.", 401) };
    }

    const rolesUrl = new URL(
      supabaseUrl.replace(/\/$/, "") + "/rest/v1/staff_roles",
    );
    rolesUrl.search = new URLSearchParams({
      select: "role",
      property_id: "eq." + propertyId,
      user_id: "eq." + user.id,
      limit: "1",
    }).toString();

    const roleResponse = await fetch(rolesUrl, {
      headers: serviceHeaders(serviceKey),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!roleResponse.ok) {
      return {
        response: error("Staff permissions could not be verified.", 503),
      };
    }

    const rows = (await roleResponse.json()) as Array<{ role?: unknown }>;
    const role = rows[0]?.role;
    if (role !== "owner" && role !== "manager" && role !== "reception") {
      return {
        response: error("You do not have access to the staff inbox.", 403),
      };
    }

    if (
      !options.allowAal1 &&
      (role === "owner" || role === "manager") &&
      claims.aal !== "aal2"
    ) {
      return {
        response: error("Complete two-factor verification to continue.", 403),
      };
    }

    if (
      options.maxMfaAgeSeconds !== undefined &&
      (role === "owner" || role === "manager")
    ) {
      const now = Math.floor(Date.now() / 1000);
      const maxAge = options.maxMfaAgeSeconds;
      const recentTotp = claims.amr.some(
        (method) =>
          method.method === "totp" &&
          method.timestamp >= now - maxAge &&
          method.timestamp <= now + 30,
      );
      if (!recentTotp) {
        return {
          response: error(
            "Re-verify your authenticator before changing integrations.",
            403,
          ),
        };
      }
    }

    return {
      staff: {
        userId: user.id,
        propertyId,
        role,
      },
    };
  } catch {
    return {
      response: error("Staff authentication is temporarily unavailable.", 503),
    };
  }
}

export function hasSameOrigin(request: Request): boolean {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return false;
  try {
    return request.headers.get("origin") === new URL(siteUrl).origin;
  } catch {
    return false;
  }
}
