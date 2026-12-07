# Nafah AI (نفح) — AWG & Micro-Climate Forecaster for Al Dhafra

Tatweer Hackathon 2026 · **Track 1 — Environment** (Ma Hawa Environment Award)

## Protect · Threat · Evidence

| | |
|---|---|
| **What we protect** | Al Dhafra's water: the groundwater beneath Liwa's farms and the water security of remote farms and desert camps. |
| **What threatens it** | Over-pumping of brackish groundwater (rising soil salinity), long-distance water trucking, and atmospheric water generators (AWGs) run on fixed schedules that burn electricity in dry hours and clog their filters in dust storms. |
| **Evidence we reduce harm** | Nafah forecasts the hours when air holds the most condensable water, runs AWGs only then, and flags dust before it clogs filters — turning AWGs into a reliable, lower-energy backup supply that offsets groundwater pumping. The Impact Evidence panel shows, per farm and per fleet each month: groundwater offset, energy and AED saved for the same water, truck trips and CO₂ avoided — and, honestly, the energy and CO₂ the AWG water itself costs. All figures are **modelled** (see assumptions). |

**Hackathon docs:** [3-minute demo script](docs/DEMO_SCRIPT.md) · [6-slide pitch outline](docs/PITCH_OUTLINE.md) · [build-phase checklist](docs/BUILD_CHECKLIST.md)

## Architecture

```mermaid
flowchart LR
  OM[Open-Meteo<br/>weather + air quality] --> D[Data layer<br/>live or labelled sample]
  D --> E[Physics engine<br/>dew point · L/h · kWh/L · dust · filter]
  E --> UI[Dashboard<br/>EN / AR · RTL]
  E --> C[/api/analyze/]
  C -->|forced tool call| CL[Claude]
  CL -->|zod + coverage checks| C
  C -->|plan or fallback| UI
  E --> I[Impact model<br/>groundwater · kWh · AED · CO₂]
  I --> UI
  UI --> R[CSV · Print/PDF report]
  E --> API[/api/v1/forecast<br/>OpenAPI/]
  API --> IOT[AWG controllers · IoT]
  E --> CRON[/api/cron/alerts<br/>Vercel Cron 05:00 & 17:00 GST/]
  CRON --> TW[Twilio SMS / WhatsApp]
  CRON --> RS[Resend email]
```

## Build status

| Phase | Status |
|---|---|
| 1 — Yield & efficiency engine (+ Open-Meteo data layer, tests) | ✅ Done |
| 2 — Dashboard (KPIs, schedule, 48 h charts, inland vs coastal) | ✅ Done |
| 3 — AI Operations Copilot + English/Arabic (RTL) toggle | ✅ Done |
| 4 — Impact Evidence panel + CSV / printable PDF report | ✅ Done |
| 5 — Public API (`/api/v1/forecast` + OpenAPI) & WhatsApp/SMS/email alerts | ✅ Done |

## Quick start

```bash
npm install
npm test               # 42 unit tests: engine, copilot, impact, CSV, API, alerts, EN/AR dictionary
npm run cache:sample   # replace the illustrative fallback with a REAL Liwa capture
npm run dev            # → http://localhost:3000
```

Copy `.env.example` to `.env.local`. Open-Meteo needs no key. For the AI copilot set
`ANTHROPIC_API_KEY` (server-side only); without it the copilot returns the rule-based plan, labelled as such.

## Project layout

```
src/app/
  page.tsx               dashboard entry
  api/forecast/route.ts  GET /api/forecast?site=liwa | ?lat=&lon=  → forecast + modelled analysis
  api/analyze/route.ts   POST {site} | {lat,lon} → Claude operator plan (validated) or rule-based fallback
  api/v1/forecast/route.ts  public API for controllers (CORS, validated params)
  api/cron/alerts/route.ts  scheduled alert digest (Bearer CRON_SECRET)
src/components/
  Dashboard.tsx          tabs: Site forecast · Inland vs coastal
  KpiCards.tsx           24h yield · optimal window · kWh/L + score · filter health
  ScheduleStrip.tsx      48 hourly cells (full / reduced / standby) with the reason per hour
  ForecastCharts.tsx     synced charts: yield (run windows shaded), humidity, dust vs thresholds
  CompareView.tsx        two sites side by side: metrics table + output overlay
  ProtectStrip.tsx       Protect · Threat · Evidence banner (Track 1 judging frame)
  CopilotPanel.tsx       AI Operations Copilot: summary, maintenance alert, schedule blocks
  LangProvider.tsx       English/Arabic toggle: lang, dir=rtl, Arabic font, remembered per browser
  ImpactPanel.tsx        Impact Evidence: inputs, per-farm / fleet monthly table, editable assumptions, exports
  PrintReport.tsx        print-only Operations & Impact report (Print / save as PDF)
src/lib/
  config/awg.ts          ← every model constant (recalibrate here)
  engine/
    psychrometrics.ts    Magnus formula: vapour pressure, absolute humidity, dew point
    yield.ts             L/h, kWh/L, efficiency score, operating mode
    dust.ts              dust alerts, pre-filter health
    analyze.ts           analyzeForecast(): full 48 h plan, harvest windows, 24 h totals
    engine.test.ts       unit tests
  data/
    openMeteo.ts         Forecast + Air Quality APIs, merged by hour (Asia/Dubai)
    index.ts             getForecast(): live first, labelled cached sample on failure
  copilot/
    prompt.ts            system prompt, forced tool schema, 24-row data table for Claude
    schema.ts            zod validation of Claude's answer
    fallback.ts          rule-based bilingual plan + coverage / safety checks
  impact.ts              monthly impact model (groundwater, kWh/AED, trucks, CO₂)
  report.ts              CSV report builder (UTF-8 BOM for Arabic in Excel)
  v1.ts                  public API response builder + query validation
  alerts/compose.ts      what to alert on (12 h ahead) + bilingual message
  alerts/send.ts         Twilio / Resend over HTTPS; mock mode by default
  i18n.ts                every UI string in English and Arabic
  locations.ts           Liwa (default), Madinat Zayed, Ruwais, Al Sila
public/openapi.json      OpenAPI 3.1 spec for /api/v1/forecast
vercel.json              cron schedule for alerts
docs/                    demo script, pitch outline, build checklist
data/sample-liwa.json    offline fallback (currently ILLUSTRATIVE — see below)
scripts/cache-sample.ts  records a real Open-Meteo capture into data/sample-liwa.json
```

## Dashboard design notes
- Every modelled number carries a **Modelled** tag; the data source badge shows *Live · Open-Meteo* or an amber *sample* label.
- Charts never use two y-axes: yield, humidity and dust are separate charts sharing one time axis (hover syncs across them).
- Series colours (blue `#338ced`, orange `#e76624`) pass colour-blind and contrast checks on the dark surface; warnings use amber with an icon and text, never colour alone.

## Impact Evidence (Track 1 judging)
Basis: **one AWG per farm**, next-24 h forecast repeated for 30 days (editable). Each farm uses AWG water up to its daily need; every liter delivered is a liter **not pumped from groundwater or trucked in**.

| Metric | How it's calculated |
|---|---|
| Groundwater pumping offset | min(unit output, farm need) × days |
| Energy saved vs 24/7 | delivered liters × (24/7 kWh/L − scheduled kWh/L) — **same water both ways** |
| Electricity cost saved | energy saved × tariff (default 0.30 AED/kWh) |
| Truck trips avoided | delivered liters ÷ truck capacity (default 10,000 L) |
| CO₂ avoided | energy saved × grid factor (default 0.40 kg/kWh); trucks: trips × round trip km (120) × 1.0 kg/km |
| Honest costs | AWG electricity used, its AED cost and CO₂ are shown too |

All defaults are **planning assumptions**, editable in the panel — replace them with your utility's and fleet's figures before quoting.
**Exports:** *Download CSV* (summary, impact, assumptions, 48 hourly rows; opens in Excel with Arabic intact) and *Print / save as PDF* (a one-page A4 report in the active language).

**Example (illustrative December sample, 10 farms × 300 L/day):** ≈ 22,900 L/month of groundwater offset, ≈ 3,700 kWh and 1,100 AED saved vs 24/7 timers, ≈ 1.5 t CO₂ avoided by scheduling. The water itself costs ≈ 0.43 AED and 0.57 kg CO₂ per liter at these assumptions — Nafah lowers that, it doesn't make it zero. Humid coastal sites and summer months produce far more.

## AI Operations Copilot
- The server fetches the forecast itself (the browser can't inject numbers), runs the engine, and sends Claude the unit spec, thresholds, engine totals and a 24-row table (temperature, RH, dew point, absolute humidity, potential L/h, kWh/L, engine mode, dust, PM10, filter health).
- Claude must answer through a forced tool call (`submit_operations_plan`) → `operating_schedule` blocks, `maintenance_alert`, `summary_en`, `summary_ar`.
- The answer is accepted only if it passes **zod**, covers all 24 hours with contiguous blocks, and never runs the unit when the dew point is below the coil limit. Otherwise — or with no key / API error — the panel shows the **rule-based plan**, clearly labelled with the reason.
- Model: `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`).

## App layout (tabs)
- **Today** — one plain-language verdict ("Good hours ahead"), what to do and when (Run · Pause · Clean filter), three big numbers, a 24 h timeline and the AI copilot.
- **Charts** — KPIs, hourly schedule, yield / humidity / dust charts.
- **Impact** — Protect · Threat · Evidence and the monthly impact panel with CSV / PDF export.
- **Compare sites** — inland vs coastal.
- **Get alerts** — anyone can subscribe by WhatsApp, SMS or email.

## Alert sign-ups
1. In Vercel: **Storage → Create → Upstash for Redis → Connect to nafah-ai** (adds `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
2. Add Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_SMS_FROM`) and/or Resend (`RESEND_API_KEY`, `ALERT_EMAIL_FROM`), set `ALERTS_MODE=live` and `CRON_SECRET`, then redeploy.
3. People sign up in the **Get alerts** tab → they get a welcome message → the 05:00 / 17:00 job sends each person only the alert types they picked, with a one-click unsubscribe link (the link asks for confirmation so link previews can't unsubscribe anyone).
Contacts are validated (UAE numbers like `050…` become `+97150…`), stored only for alerts, and shown masked in logs.

## Public API
```bash
curl "https://<your-app>/api/v1/forecast?site=liwa&capacity=1000"
curl "https://<your-app>/api/v1/forecast?lat=24.11&lon=52.73&capacity=500&hours=24"
```
Returns hourly modelled yield, kWh/L, recommended mode and reason, run windows, best window, dust alert and filter health. `capacity` (L/day) scales liters and kWh; kWh/L is unchanged. Open CORS for devices. Header `X-Nafah-Data-Source: live | cached-sample`. Full schema: [`/openapi.json`](public/openapi.json).

## Alerts (WhatsApp / SMS / email)
`/api/cron/alerts` runs at **05:00 and 17:00 GST** (`vercel.json`, in UTC). For each site in `ALERT_SITES` it looks **12 h ahead** and sends one bilingual digest if there is a dust alert or a run window worth ≥ 10 L — so each event is announced once, with lead time.
- **Safe by default:** `ALERTS_MODE=mock` sends nothing. Alerts are **never** sent from sample data.
- **Preview:** `curl -H "Authorization: Bearer $CRON_SECRET" "https://<app>/api/cron/alerts?dryRun=1"`
- **Go live:** set `ALERTS_MODE=live` plus Twilio (`TWILIO_*`, `ALERT_TO`; prefix numbers with `whatsapp:` for WhatsApp) and/or Resend (`RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`).
- Check your Vercel plan's cron limits; keep one schedule if two aren't allowed.

## Deploy (Vercel)
1. Push the repo to GitHub → *New Project* on Vercel → import.
2. Add env vars from `.env.example` (at least `ANTHROPIC_API_KEY`, `CRON_SECRET`).
3. Deploy, open the URL, confirm the badge says **Live · Open-Meteo**.
4. Run `npm run cache:sample` locally, commit `data/sample-liwa.json`, redeploy — the offline fallback is now real Liwa data.

## Arabic / RTL
The language button switches every string, sets `dir="rtl"` and an Arabic font (IBM Plex Sans Arabic). Charts and the hourly strip stay left-to-right, as time axes do in Arabic dashboards. Arabic uses Western digits. A test checks every Arabic string exists and keeps the same `{placeholders}` as English.

## Physics model & assumptions (all outputs are *modelled*)

Reference unit: generic commercial **refrigerant (vapour-compression) AWG, 500 L/day rated at 27 °C / 60 % RH, 7.3 kW** (≈ 0.35 kWh/L at the rating point). Replace the values in `src/lib/config/awg.ts` with a manufacturer datasheet to calibrate.

1. **Absolute humidity** — Magnus formula (Sonntag coefficients 17.62 / 243.12 °C):
   `es = 6.112·exp(17.62·T / (243.12 + T))` hPa, `AH = 216.7 · (RH/100 · es) / (T + 273.15)` g/m³.
2. **Condensable water** — air leaves the cold coil saturated at **5 °C**, so water per m³ = `AH(intake) − AH_sat(5 °C)`.
3. **Yield** — rated L/h × (condensable water ÷ condensable water at the rating point) × temperature factor, capped at 1.3× rated (compressor/coil limit).
4. **Condensation gate** — dew point < 5 °C → no water → standby.
5. **Temperature factor** — 1.0 between 20–35 °C; fades linearly to 0.55 at 48 °C and 0.6 at 8 °C.
6. **Power** — rated kW, +1.2 % per °C above 27 °C (condenser penalty). `kWh/L = kW ÷ L/h`, so cost per liter climbs steeply as humidity drops (below ~30 % RH it typically doubles or worse).
7. **Scheduling** (per 24 h block) — **full** if kWh/L ≤ max(0.5, 1.15 × day's best); **reduced** (50 % power) if ≤ max(0.9, 1.4 × day's best); never above **2.5 kWh/L**. The relative rule matters in winter: in a Liwa December (dew point ≈ 9–10 °C) no hour reaches summer-level efficiency, so Nafah runs that day's best hours (cool, humid nights) and idles the dry afternoons.
8. **Efficiency score** — 100 at ≤ 0.3 kWh/L, 0 at ≥ 3.0 kWh/L, linear between.
9. **Dust** — alert "High Dust Load — Schedule Air Filter Purge" when dust > 150 µg/m³ or PM10 > 100 µg/m³. Particle load = max(PM10, dust).
10. **Filter health** — starts at 100 %; each running hour loads `load × 3,500 m³/h × power fraction × 90 % capture` grams onto a filter that holds 500 g.
11. **Energy saved** — per liter: scheduled liters × (24/7 average kWh/L − scheduled average kWh/L). The two options make different volumes, so only the per-liter comparison is fair.

**Example (illustrative sample, Liwa-type December day):** the schedule makes 76 L at 1.44 kWh/L vs. 1.60 kWh/L running 24/7 — **10 % less energy per liter** (12 kWh saved for the same 76 L), with the best window 00:00–11:00. *Compare per liter: a 24/7 unit makes more water in total (110 L) but each liter costs more.* The day-2 dust event (peak ≈ 420 µg/m³) falls in standby hours, so the filter is barely loaded.

### Limits
- These are engineering estimates, not measurements; real units differ (coil temperature, defrost, airflow). Field calibration against a real unit's logs is the first pilot step.
- `data/sample-liwa.json` is **synthetic** until you run `npm run cache:sample`; the UI labels it "Illustrative sample · not real data".

## Data sources
- [Open-Meteo Forecast API](https://open-meteo.com/en/docs) — `temperature_2m`, `relative_humidity_2m`, `dew_point_2m`
- [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) — `pm10`, `pm2_5`, `dust` (CAMS)
