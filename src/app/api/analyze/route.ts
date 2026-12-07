/**
 * POST /api/analyze   body: { "site": "liwa" }  or  { "lat": 23.1, "lon": 53.8 }
 *
 * The server fetches the forecast itself (clients can't inject numbers), runs
 * the engine, and asks Claude for a bilingual operator plan via a forced tool
 * call. The answer is validated (zod + schedule coverage). Any failure —
 * no key, API error, invalid output — returns the rule-based plan instead.
 */
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { getForecast } from "@/lib/data";
import { analyzeForecast } from "@/lib/engine";
import { findSite, type Site } from "@/lib/locations";
import { PLAN_TOOL, SYSTEM_PROMPT, buildUserPrompt } from "@/lib/copilot/prompt";
import { checkCoverage, rulePlan, runsWhenImpossible } from "@/lib/copilot/fallback";
import { PlanSchema } from "@/lib/copilot/schema";
import type { CopilotPlan, CopilotResponse } from "@/lib/copilot/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export async function POST(req: NextRequest) {
  let body: { site?: string; lat?: number; lon?: number } = {};
  try {
    body = await req.json();
  } catch {}

  let site: Site = findSite(body.site);
  if (typeof body.lat === "number" && typeof body.lon === "number") {
    if (body.lat < 22 || body.lat > 26.5 || body.lon < 51 || body.lon > 56.5) {
      return NextResponse.json({ error: "lat/lon must be inside the UAE" }, { status: 400 });
    }
    site = {
      id: "custom",
      nameEn: `Custom (${body.lat.toFixed(2)}, ${body.lon.toFixed(2)})`,
      nameAr: `موقع مخصص (${body.lat.toFixed(2)}، ${body.lon.toFixed(2)})`,
      lat: body.lat,
      lon: body.lon,
      zone: "inland",
    };
  }

  const forecast = await getForecast(site.lat, site.lon, 24);
  const analysis = analyzeForecast(forecast.hours, DEFAULT_AWG);
  const hours = analysis.hours.slice(0, 24);
  const fallback = (why: string): CopilotResponse => ({
    author: "rules",
    model: null,
    fallbackReason: why,
    plan: rulePlan(analysis, site, DEFAULT_AWG),
    site: { id: site.id, nameEn: site.nameEn, nameAr: site.nameAr },
    generatedAt: new Date().toISOString(),
  });

  if (!hours.length) return NextResponse.json(fallback("no forecast hours"));
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json(fallback("no API key set"));

  try {
    const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2500,
      system: SYSTEM_PROMPT,
      tools: [PLAN_TOOL],
      tool_choice: { type: "tool", name: PLAN_TOOL.name },
      messages: [{ role: "user", content: buildUserPrompt(site.nameEn, analysis, forecast.hours, DEFAULT_AWG) }],
    });

    const toolUse = msg.content.find((c) => c.type === "tool_use");
    if (!toolUse || toolUse.type !== "tool_use") return NextResponse.json(fallback("model returned no plan"));

    const parsed = PlanSchema.safeParse(toolUse.input);
    if (!parsed.success) {
      console.warn("[analyze] invalid plan", parsed.error.issues.slice(0, 3));
      return NextResponse.json(fallback("model output failed validation"));
    }
    const plan: CopilotPlan = parsed.data;

    const coverage = checkCoverage(plan, hours.map((h) => h.time));
    if (coverage) {
      console.warn("[analyze] schedule coverage:", coverage);
      return NextResponse.json(fallback("model schedule did not cover all 24 hours"));
    }
    if (runsWhenImpossible(plan, hours)) {
      return NextResponse.json(fallback("model scheduled hours where no water can form"));
    }

    const res: CopilotResponse = {
      author: "claude",
      model: msg.model,
      fallbackReason: null,
      plan,
      site: { id: site.id, nameEn: site.nameEn, nameAr: site.nameAr },
      generatedAt: new Date().toISOString(),
    };
    return NextResponse.json(res);
  } catch (e) {
    const why = e instanceof Anthropic.APIError ? `API error ${e.status ?? ""}`.trim() : "API unreachable";
    console.warn("[analyze]", why, e instanceof Error ? e.message : e);
    return NextResponse.json(fallback(why));
  }
}
