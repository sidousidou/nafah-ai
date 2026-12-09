/**
 * POST /api/ask  { site, question, lang, history?: {role, text}[] }
 * Answers operator questions grounded in the live forecast + Nafah's model.
 * The server builds the context itself; without a key it answers from rules.
 */
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { getForecast } from "@/lib/data";
import { analyzeForecast } from "@/lib/engine";
import { findSite } from "@/lib/locations";
import { buildUserPrompt } from "@/lib/copilot/prompt";
import { rulePlan } from "@/lib/copilot/fallback";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

const SYSTEM = `You are "Ask Nafah", the assistant inside Nafah AI, which forecasts atmospheric water generator (AWG) output for farms and desert camps in Al Dhafra, UAE.
Answer the operator's question using ONLY the forecast data and model output provided. Be practical and specific: give times (Gulf Standard Time), litres and kWh per litre where useful.
- Reply in the same language as the question (Arabic → Modern Standard Arabic with Western digits).
- At most 110 words. Plain sentences, no headings, no markdown tables.
- All yield/energy/filter figures are modelled estimates, not measurements; say so if the user asks about accuracy.
- If the question is outside AWGs, water, weather, dust or this app, say briefly that you can only help with Nafah topics.
- Never invent data that is not in the context.`;

type Turn = { role: "user" | "assistant"; text: string };

export async function POST(req: NextRequest) {
  let body: { site?: string; question?: unknown; lang?: string; history?: unknown } = {};
  try {
    body = await req.json();
  } catch {}
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
  if (!question) return NextResponse.json({ error: "question" }, { status: 400 });
  const history: Turn[] = Array.isArray(body.history)
    ? (body.history as Turn[])
        .filter((h) => (h?.role === "user" || h?.role === "assistant") && typeof h.text === "string")
        .slice(-6)
        .map((h) => ({ role: h.role, text: h.text.slice(0, 800) }))
    : [];

  const site = findSite(body.site);
  const forecast = await getForecast(site.lat, site.lon, 24);
  const analysis = analyzeForecast(forecast.hours, DEFAULT_AWG);

  const fallback = (why: string) => {
    const plan = rulePlan(analysis, site, DEFAULT_AWG);
    return NextResponse.json({ author: "rules", why, answer: body.lang === "ar" ? plan.summary_ar : plan.summary_en });
  };
  if (!process.env.ANTHROPIC_API_KEY) return fallback("no API key set");

  try {
    const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
    const context = buildUserPrompt(site.nameEn, analysis, forecast.hours, DEFAULT_AWG).replace(/Write the plan.*$/s, "");
    const messages = [
      { role: "user" as const, content: `Context for ${site.nameEn} (data source: ${forecast.source}):\n${context}` },
      { role: "assistant" as const, content: "Understood. I will answer from this data only." },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: "user" as const, content: question },
    ];
    const msg = await client.messages.create({ model: MODEL, max_tokens: 400, system: SYSTEM, messages });
    const answer = msg.content
      .map((c) => (c.type === "text" ? c.text : ""))
      .join("")
      .trim();
    return answer ? NextResponse.json({ author: "claude", model: msg.model, answer }) : fallback("empty answer");
  } catch (e) {
    const why = e instanceof Anthropic.APIError ? `API error ${e.status ?? ""}`.trim() : "API unreachable";
    console.warn("[ask]", why, e instanceof Error ? e.message : e);
    return fallback(why);
  }
}
