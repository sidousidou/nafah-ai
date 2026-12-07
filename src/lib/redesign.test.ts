import { test } from "node:test";
import assert from "node:assert/strict";
import { maskContact, normalizePhone, validateSubscription, subscriberId, saveSubscriber, listSubscribers, storeConfig, type Subscriber } from "./subscribers";
import { deliverTo, channelStatus } from "./alerts/send";
import { composeForSubscriber, welcomeMessage } from "./alerts/compose";
import { buildInsights, mergeBlocks } from "./insights";
import { analyzeForecast, addHours } from "./engine/analyze";
import { dewPoint } from "./engine/psychrometrics";
import { toJsonSafe, type ApiForecast } from "./api-types";
import { DEFAULT_AWG as cfg } from "./config/awg";
import { appUrl, unsubscribeLink } from "./appUrl";

// --- phone / email / form validation ---
test("normalizePhone handles UAE formats and rejects junk", () => {
  assert.equal(normalizePhone("+971 50 123 4567"), "+971501234567");
  assert.equal(normalizePhone("00971-50-123-4567"), "+971501234567");
  assert.equal(normalizePhone("0501234567"), "+971501234567");
  assert.equal(normalizePhone("(+44) 7700 900123"), "+447700900123");
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone("hello"), null);
});

test("validateSubscription: happy path and each error", () => {
  const base = { site: "liwa", channel: "whatsapp", contact: "050 123 4567", kinds: ["dust", "window", "dust"], consent: true, lang: "ar", name: "  Saeed " };
  const ok = validateSubscription(base);
  assert.ok(ok.ok && ok.value.contact === "+971501234567" && ok.value.kinds.length === 2 && ok.value.name === "Saeed" && ok.value.lang === "ar");
  const err = (o: object) => (validateSubscription({ ...base, ...o }) as { error: string }).error;
  assert.equal(err({ consent: false }), "consent");
  assert.equal(err({ site: "paris" }), "site");
  assert.equal(err({ channel: "fax" }), "channel");
  assert.equal(err({ contact: "abc" }), "phone");
  assert.equal(err({ channel: "email", contact: "not-an-email" }), "email");
  assert.equal(err({ kinds: [] }), "kinds");
  const em = validateSubscription({ ...base, channel: "email", contact: " Ops@Farm.AE " });
  assert.ok(em.ok && em.value.contact === "ops@farm.ae");
});

test("subscriberId is stable per contact+site; masking hides most digits", async () => {
  assert.equal(await subscriberId("sms", "+971501234567", "liwa"), await subscriberId("sms", "+971501234567", "liwa"));
  assert.notEqual(await subscriberId("sms", "+971501234567", "liwa"), await subscriberId("sms", "+971501234567", "ruwais"));
  assert.equal(maskContact("+971501234567"), "+97150 *** 4567");
  assert.equal(maskContact("saeed@gmail.com"), "s***@gmail.com");
});

// --- storage (Upstash REST, faked) ---
test("storage: no config → not saved; with config → HSET/HGETALL", async () => {
  const sub: Subscriber = { id: "abc", token: "t", name: "", site: "liwa", channel: "sms", contact: "+971501234567", kinds: ["dust"], lang: "en", createdAt: "x" };
  assert.equal(await saveSubscriber(sub, {}), false);
  assert.equal(storeConfig({}), null);
  const store = new Map<string, string>();
  const calls: unknown[] = [];
  const fake = (async (_url: string, init: RequestInit) => {
    const cmd = JSON.parse(String(init.body)) as string[];
    calls.push(cmd);
    if (cmd[0] === "HSET") store.set(cmd[2], cmd[3]);
    const result = cmd[0] === "HGETALL" ? [...store.entries()].flat() : 1;
    return new Response(JSON.stringify({ result }), { status: 200 });
  }) as unknown as typeof fetch;
  const env = { KV_REST_API_URL: "https://x.upstash.io/", KV_REST_API_TOKEN: "tok" };
  assert.equal(await saveSubscriber(sub, env, fake), true);
  const list = await listSubscribers(env, fake);
  assert.equal(list.length, 1);
  assert.equal(list[0].contact, "+971501234567");
  assert.deepEqual(calls[0], ["HSET", "nafah:subscribers", "abc", JSON.stringify(sub)]);
});

// --- delivery to one person ---
test("deliverTo: WhatsApp adds prefixes, SMS uses SMS sender, email uses Resend, missing config is explained", async () => {
  const seen: { url: string; body: string }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    seen.push({ url, body: String(init.body) });
    return new Response(JSON.stringify({ sid: "SM1", id: "e1" }), { status: 200 });
  }) as unknown as typeof fetch;
  const env = { ALERTS_MODE: "live", TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "x", TWILIO_WHATSAPP_FROM: "+14155238886", TWILIO_SMS_FROM: "+15550001111", RESEND_API_KEY: "re_1" };
  const msg = { subject: "S", text: "T" };
  assert.ok((await deliverTo(msg, { channel: "whatsapp", contact: "+971501234567" }, env, fake)).ok);
  const wa = new URLSearchParams(seen[0].body);
  assert.equal(wa.get("To"), "whatsapp:+971501234567");
  assert.equal(wa.get("From"), "whatsapp:+14155238886");
  await deliverTo(msg, { channel: "sms", contact: "+971501234567" }, env, fake);
  assert.equal(new URLSearchParams(seen[1].body).get("From"), "+15550001111");
  await deliverTo(msg, { channel: "email", contact: "a@b.ae" }, env, fake);
  assert.match(seen[2].url, /resend/);
  const missing = await deliverTo(msg, { channel: "email", contact: "a@b.ae" }, { ALERTS_MODE: "live" });
  assert.equal(missing.ok, false);
  assert.match(missing.error ?? "", /not set up/);
  assert.equal((await deliverTo(msg, { channel: "sms", contact: "+1" }, { ALERTS_MODE: "mock" }, fake)).channel, "mock");
  assert.deepEqual(channelStatus(env), { whatsapp: true, sms: true, email: true });
  assert.deepEqual(channelStatus({ TWILIO_ACCOUNT_SID: "a", TWILIO_AUTH_TOKEN: "b", TWILIO_FROM: "whatsapp:+1" }), { whatsapp: true, sms: false, email: false });
});

test("per-subscriber message keeps only chosen kinds and adds unsubscribe link", () => {
  const items = [
    { kind: "dust" as const, from: "2026-12-07T22:00", peak: 300, severity: "medium" as const },
    { kind: "window" as const, start: "2026-12-07T17:00", end: "2026-12-08T05:00", yieldL: 70, kwhPerLiter: 1.0 },
  ];
  const site = { nameEn: "Liwa Oasis", nameAr: "واحة ليوا" };
  const onlyDust = composeForSubscriber(site, items, ["dust"], "https://x/api/unsubscribe?id=1&t=2")!;
  assert.match(onlyDust.text, /Dust/);
  assert.doesNotMatch(onlyDust.text, /run window/);
  assert.match(onlyDust.text, /unsubscribe\?id=1&t=2/);
  assert.equal(composeForSubscriber(site, [items[1]], ["dust"], null), null);
  const w = welcomeMessage(site, ["dust", "window"], null);
  assert.match(w.text, /subscribed/);
  assert.match(w.text, /تم اشتراكك/);
  assert.equal(unsubscribeLink(appUrl({ VERCEL_PROJECT_PRODUCTION_URL: "nafah-ai.vercel.app" }), "a b", "t"), "https://nafah-ai.vercel.app/api/unsubscribe?id=a%20b&t=t");
});

// --- Today insights ---
function api(hoursSpec: (i: number) => { t: number; rh: number; dust?: number }): ApiForecast {
  const w = Array.from({ length: 24 }, (_, i) => {
    const s = hoursSpec(i);
    return { time: addHours("2026-12-07T00:00", i), temperatureC: s.t, relativeHumidity: s.rh, dewPointC: dewPoint(s.t, s.rh), pm10: s.dust ?? 30, pm25: 9, dust: s.dust ?? 30 };
  });
  const a = analyzeForecast(w, cfg);
  return toJsonSafe({
    site: { id: "liwa", nameEn: "Liwa Oasis", nameAr: "واحة ليوا", lat: 23.13, lon: 53.78, zone: "inland" },
    source: "live", sourceLabel: "", sampleKind: null, fetchedAt: "x",
    analysis: { ...a, hours: a.hours.map((h, i) => ({ ...h, pm10: w[i].pm10, dust: w[i].dust })) },
  }) as unknown as ApiForecast;
}

test("insights: humid night + dry day → run block, pause block, verdict, dust action", () => {
  const d = api((i) => ({ t: i >= 11 && i <= 16 ? 34 : 24, rh: i >= 11 && i <= 16 ? 18 : 72, dust: i === 14 ? 400 : 30 }));
  const ins = buildInsights(d);
  assert.ok(["great", "good"].includes(ins.verdict), ins.verdict);
  assert.ok(ins.runBlock && ins.runBlock.mode === "full");
  assert.ok(ins.pauseBlock && ins.pauseBlock.start === "2026-12-07T11:00");
  assert.ok(ins.dust && ins.dust.from === "2026-12-07T14:00");
  const blocks = mergeBlocks(d.analysis.hours.slice(0, 24));
  assert.equal(blocks.reduce((s, b) => s + b.hours, 0), 24);
});

test("insights: bone-dry day → verdict none, no run block", () => {
  const ins = buildInsights(api(() => ({ t: 35, rh: 10 })));
  assert.equal(ins.verdict, "none");
  assert.equal(ins.runBlock, null);
  assert.equal(ins.liters, 0);
});
