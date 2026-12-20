import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff/auth";
import { accessTokenFromRequest } from "@/lib/staff/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (auth.staff) {
    return NextResponse.json(
      { authenticated: true, role: auth.staff.role },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (auth.response.status === 403) {
    const body = await auth.response.clone().json() as { error?: string };
    if (body.error?.includes("two-factor")) {
      return NextResponse.json(
        { authenticated: false, needsMfa: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
  }
  const token = accessTokenFromRequest(request);
  if (!token) {
    return NextResponse.json({ authenticated: false }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return auth.response;
}
