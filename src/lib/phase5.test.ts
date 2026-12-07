import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AWG as cfg } from "./config/awg";
import { analyzeForecast, addHours } from "./engine/analyze";
import { dewPoint } from "./engine/psychrometrics";
import { SITES } from "./locations";
import type { WeatherHour } from "./types";
import { buildV1Response, parseV1Query } from "./v1";
import { composeMessage, detectAlerts, DEFAULT_ALERT_OPTIONS } from "./alerts/compose";
import { deliver } from "./alerts/send";

function series(n = 24, dustFrom?: number): WeatherHour[] {
  return Array.from({ length: n }, (_, i) => {
    const time = addHours("2026-12-27T17:00", i); // like a 17:00 cron run
    const hod = (17 + i) % 24;
    const dry = hod >= 11 && hod <= 16;
    const t = dry ? 27 : 17;
    const rh = dry ? 32 : 78;
    const dust = dustFrom != null && i >= dustFrom && i < dustFrom + 4 ? 380 : 30;
    return { time, temperatureC: t, relativeHumidity: rh, dewPointC: dewPoint(t, rh), pm10: dust, pm25: 9, dust };
  });
}

// --- v1 API ---
test("parseV1Query: site, lat/lon, defaults and errors", () => {
  const q = (s: string) => parseV1Query(new URLSearchParams(s), SITES);
  assert.deepEqual(q("site=liwa"), { lat: 23.13, lon: 53.78, name: "Liwa Oasis", capacity: 500, hours: 48 });
  const p = q("lat=24.1&lon=52.7&capacity=1000&hours=24");
  assert.ok(!("error" in p) && p.capacity === 1000 && p.hours === 24);
  assert.match((q("lat=40&lon=10") as { error: string }).error, /inside the UAE/);
  assert.match((q("lat=24") as { error: string }).error, /lat & lon/);
  assert.match((q("site=paris") as { error: string }).error, /unknown site/);
  assert.match((q("site=liwa&capacity=0") as { error: string }).error, /capacity/);
  assert.match((q("site=liwa&hours=2.5") as { error: string }).error, /hours/);
});

test("buildV1Response scales liters/kWh by capacity, not kWh/L; JSON-safe", () => {
  const w = series(24);
  const a = analyzeForecast(w, cfg);
  const base = { lat: 23.13, lon: 53.78, name: "Liwa Oasis", analysis: a, weather: w, source: "live" as const, sampleKind: null, fetchedAt: "x", cfg };
  const r500 = buildV1Response({ ...base, capacity: 500 });
  const r1000 = buildV1Response({ ...base, capacity: 1000 });
  assert.ok(Math.abs(r1000.next_24h.scheduled_yield_l - 2 * r500.next_24h.scheduled_yield_l) <= 0.2);
  assert.equal(r1000.next_24h.avg_kwh_per_liter, r500.next_24h.avg_kwh_per_liter);
  assert.equal(r500.hourly.length, 24);
  assert.equal(r500.modelled, true);
  const json = JSON.stringify(r500);
  assert.ok(!json.includes("Infinity") && !json.includes("NaN"));
  assert.ok(r500.hourly.every((h) => h.kwh_per_liter === null || Number.isFinite(h.kwh_per_liter)));
});

// --- Alerts ---
test("detectAlerts: evening run brings a window; dust within horizon is flagged", () => {
  const a = analyzeForecast(series(24, 5), cfg);
  const items = detectAlerts(a, DEFAULT_ALERT_OPTIONS);
  const dust = items.find((i) => i.kind === "dust");
  const win = items.find((i) => i.kind === "window");
  assert.ok(dust && dust.kind === "dust" && dust.from === "2026-12-27T22:00" && dust.peak === 380);
  assert.ok(win && win.kind === "window" && win.yieldL >= 10);
});

test("detectAlerts: dust beyond the 12 h horizon is not announced yet", () => {
  const a = analyzeForecast(series(24, 15), cfg);
  assert.ok(!detectAlerts(a, DEFAULT_ALERT_OPTIONS).some((i) => i.kind === "dust"));
});

test("detectAlerts: small windows are ignored; capacity scales liters", () => {
  const a = analyzeForecast(series(24), cfg);
  assert.equal(detectAlerts(a, { ...DEFAULT_ALERT_OPTIONS, minWindowYieldL: 100_000 }).length, 0);
  const one = detectAlerts(a, DEFAULT_ALERT_OPTIONS).find((i) => i.kind === "window");
  const two = detectAlerts(a, { ...DEFAULT_ALERT_OPTIONS, capacityScale: 2 }).find((i) => i.kind === "window");
  assert.ok(one?.kind === "window" && two?.kind === "window" && Math.abs(two.yieldL - 2 * one.yieldL) <= 1);
});

test("composeMessage: bilingual, short enough for WhatsApp, null when nothing to say", () => {
  const a = analyzeForecast(series(24, 5), cfg);
  const msg = composeMessage({ nameEn: "Liwa Oasis", nameAr: "واحة ليوا" }, detectAlerts(a))!;
  assert.match(msg.text, /Dust \(medium\)/); // 380 µg/m³: ≥ 2× but < 4× the PM10 threshold
  assert.match(msg.text, /غبار/);
  assert.match(msg.text, /Best run window/);
  assert.ok(msg.text.length < 1200, `length ${msg.text.length}`);
  assert.equal(composeMessage({ nameEn: "x", nameAr: "x" }, []), null);
});

// --- Delivery ---
test("deliver: mock mode sends nothing", async () => {
  let called = 0;
  const fake = (async () => {
    called++;
    return new Response("{}");
  }) as typeof fetch;
  const r = await deliver({ subject: "s", text: "t" }, { ALERTS_MODE: "mock", TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "x", TWILIO_FROM: "+1", ALERT_TO: "+971" }, fake);
  assert.equal(called, 0);
  assert.equal(r[0].channel, "mock");
});

test("deliver: live mode calls Twilio (WhatsApp + SMS) and Resend with the right shapes", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(url.includes("twilio") ? { sid: "SM1" } : { id: "em1" }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await deliver(
    { subject: "Subj", text: "Body" },
    {
      ALERTS_MODE: "live",
      TWILIO_ACCOUNT_SID: "AC123",
      TWILIO_AUTH_TOKEN: "tok",
      TWILIO_FROM: "whatsapp:+14155238886",
      ALERT_TO: "whatsapp:+971500000000, +971500000001",
      RESEND_API_KEY: "re_x",
      ALERT_EMAIL_TO: "ops@example.com",
    },
    fake,
  );
  assert.deepEqual(r.map((x) => x.channel), ["whatsapp", "sms", "email"]);
  assert.ok(r.every((x) => x.ok));
  assert.match(calls[0].url, /Accounts\/AC123\/Messages\.json$/);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Basic ${btoa("AC123:tok")}`);
  assert.equal(new URLSearchParams(String(calls[0].init.body)).get("To"), "whatsapp:+971500000000");
  assert.equal(JSON.parse(String(calls[2].init.body)).subject, "Subj");
});

test("deliver: live mode with no channels reports a clear error", async () => {
  const r = await deliver({ subject: "s", text: "t" }, { ALERTS_MODE: "live" });
  assert.equal(r[0].ok, false);
  assert.match(r[0].error ?? "", /no Twilio or Resend/);
});
