import { NextResponse } from "next/server";
import { z } from "zod";
import { hasSameOrigin, requireStaff } from "@/lib/staff/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const schema = z
  .object({
    templateName: z.string().regex(/^[a-z][a-z0-9_]{2,511}$/),
    languageCode: z.string().regex(/^[a-z]{2,3}(_[A-Z]{2})?$/),
    category: z.enum(["utility", "authentication", "marketing"]),
    purpose: z.string().trim().min(3).max(240),
    parameterCount: z.number().int().min(0).max(10).default(0),
  })
  .strict();

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

function serviceHeaders(key: string): Record<string, string> {
  const value: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) value.Authorization = "Bearer " + key;
  return value;
}

export async function GET(request: Request) {
  const auth = await requireStaff(request);
  if (!auth.staff) return auth.response;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key)
    return reply({ error: "Template registry is not configured." }, 503);

  const query = new URLSearchParams({
    select:
      "id,template_name,language_code,category,purpose,parameter_count,status,verified_at,created_at,updated_at",
    property_id: "eq." + auth.staff.propertyId,
    order: "template_name.asc,language_code.asc",
    limit: "100",
  });
  try {
    const response = await fetch(
      base + "/rest/v1/whatsapp_templates?" + query,
      {
        headers: serviceHeaders(key),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok)
      return reply(
        { error: "Template registry is temporarily unavailable." },
        503,
      );
    const templates: unknown = await response.json();
    if (!Array.isArray(templates))
      return reply({ error: "Template registry response was invalid." }, 503);
    return reply({ templates, role: auth.staff.role });
  } catch {
    return reply(
      { error: "Template registry is temporarily unavailable." },
      503,
    );
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request))
    return reply({ error: "Request origin is not allowed." }, 403);
  const auth = await requireStaff(request, { maxMfaAgeSeconds: 300 });
  if (!auth.staff) return auth.response;
  if (auth.staff.role !== "owner" && auth.staff.role !== "manager") {
    return reply(
      { error: "Only hotel owners and managers can register templates." },
      403,
    );
  }
  const length = Number(request.headers.get("content-length") || "0");
  if (length > 4000)
    return reply({ error: "Template details are too large." }, 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "A valid template definition is required." }, 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return reply(
      {
        error:
          "Check the template name, language, category, purpose and parameter count.",
      },
      400,
    );

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key)
    return reply({ error: "Template registry is not configured." }, 503);

  try {
    const response = await fetch(
      base + "/rest/v1/rpc/register_whatsapp_template",
      {
        method: "POST",
        headers: { ...serviceHeaders(key), "Content-Type": "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          p_property_id: auth.staff.propertyId,
          p_actor_user_id: auth.staff.userId,
          p_template_name: parsed.data.templateName,
          p_language_code: parsed.data.languageCode,
          p_category: parsed.data.category,
          p_purpose: parsed.data.purpose,
          p_parameter_count: parsed.data.parameterCount,
        }),
      },
    );
    if (!response.ok)
      return reply({ error: "Template registration could not be saved." }, 503);
    const result = (await response.json()) as {
      status?: string;
      error?: string;
      template?: unknown;
    };
    if (result.error === "forbidden")
      return reply({ error: "Template registration is not permitted." }, 403);
    if (result.error === "template_locked")
      return reply(
        {
          error: "This template is already reviewed and cannot be edited here.",
        },
        409,
      );
    if (result.error || result.status !== "saved" || !result.template) {
      return reply({ error: "Template registration could not be saved." }, 400);
    }
    return reply({ ok: true, template: result.template });
  } catch {
    return reply(
      { error: "Template registry is temporarily unavailable." },
      503,
    );
  }
}
