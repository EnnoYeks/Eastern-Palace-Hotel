import { NextResponse } from "next/server";

export const ACCESS_COOKIE = "eph_staff_access";
export const REFRESH_COOKIE = "eph_staff_refresh";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie") || "";
  for (const item of raw.split(";")) {
    const [key, ...value] = item.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export function accessTokenFromRequest(request: Request): string | null {
  const authorization = request.headers.get("authorization") || "";
  const match = /^Bearer ([A-Za-z0-9._~-]{40,8192})$/.exec(authorization);
  return match?.[1] || readCookie(request, ACCESS_COOKIE);
}

export function setSessionCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken: string,
  expiresIn = 3600,
) {
  response.cookies.set(
    ACCESS_COOKIE,
    accessToken,
    cookieOptions(Math.max(60, expiresIn)),
  );
  response.cookies.set(
    REFRESH_COOKIE,
    refreshToken,
    cookieOptions(60 * 60 * 24 * 30),
  );
  return response;
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", cookieOptions(0));
  response.cookies.set(REFRESH_COOKIE, "", cookieOptions(0));
  return response;
}

export function tokenClaims(
  token: string,
): { sub: string; aal: string; exp: number } | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const value = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as {
      sub?: unknown;
      aal?: unknown;
      exp?: unknown;
    };
    if (
      typeof value.sub !== "string" ||
      typeof value.aal !== "string" ||
      typeof value.exp !== "number"
    )
      return null;
    return { sub: value.sub, aal: value.aal, exp: value.exp };
  } catch {
    return null;
  }
}
