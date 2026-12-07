# Nafah AI — 3-minute demo script
**Tatweer Hackathon · Track 1 Environment · Demo day 27 Dec 2026, Mezaira'a, Liwa**

Judges score three things: what we protect, what threatens it, and evidence that we reduce harm. Every beat below lands one of them.

## Before you go on stage
- [ ] App open on the deployed URL, **Liwa Oasis** selected, English. Badge says **Live · Open-Meteo** (if it says *sample*, say so out loud — never hide it).
- [ ] Copilot already run once (so a fresh run is fast); `ANTHROPIC_API_KEY` set on Vercel.
- [ ] Second tab: `/api/v1/forecast?site=liwa&capacity=500` pretty-printed.
- [ ] Phone with WhatsApp sandbox joined, alert previewed with `?dryRun=1`.
- [ ] Offline fallback: run `npm run cache:sample` the night before so the backup data is a **real** Liwa capture.
- [ ] Rehearse to 2:45. Let numbers on screen do the talking — read them live, don't memorise them.

## Script

| Time | Screen | Say (roughly) | Lands |
|---|---|---|---|
| 0:00–0:25 | Protect · Threat · Evidence strip | "We're in Liwa. The farms around this hall drink from brackish wells — and every liter pumped raises soil salinity. Remote camps truck water in. Atmospheric water generators could be a backup supply, but they're run on timers: they burn power in dry hours and clog in dust storms." | Protect, Threat |
| 0:25–0:55 | KPI cards + hourly schedule strip | "Nafah reads the hyper-local forecast — humidity, dew point, dust — and tells each unit when the air actually holds water. Tonight's best window is *[read it]*. Tap a dry-afternoon hour: standby, and here's why." | Solution |
| 0:55–1:20 | **Inland vs coastal** tab, Liwa vs Ruwais | "Same machine, 150 km apart: *[read liters & kWh/L for both]*. One fixed schedule can't fit both. That's why this has to be hyper-local." | Threat (why timers fail) |
| 1:20–1:50 | Back to Liwa → **Generate operator plan**, then **العربية** | "Claude turns the forecast into an operator's plan — when to run, when to clean filters — and here it is in Arabic for the site team." *(Toggle language; whole UI flips right-to-left.)* | Usability |
| 1:50–2:30 | **Impact evidence** panel, slide units to 10 | "Ten Liwa farms: *[read groundwater offset]* liters a month not pumped from the aquifer, *[kWh / AED saved]* versus timers for the same water, *[truck trips]* avoided. And we're honest: AWG water is energy-hungry — *[AED/L]* per liter — Nafah cuts that, it doesn't pretend it's free." | **Evidence** |
| 2:30–2:45 | Dust banner / phone WhatsApp alert | "When a dust storm is coming, the operator gets this — in English and Arabic — before the filter clogs." | Evidence (maintenance) |
| 2:45–3:00 | API tab | "And it's an open API, so Ma Hawa's controllers can call it directly. Our ask: a 3-month pilot on Ma Hawa units at Liwa farms, to calibrate the model against real logs." | Pilot ask |

## Likely judge questions
- **"Are these numbers measured?"** — No, modelled from forecast weather with a generic refrigerant AWG; the pilot's first job is calibration against a real unit's logs. Every figure is labelled *Modelled*.
- **"Why so little water in December?"** — Inland desert air in winter has a low dew point; that's physics, and exactly why scheduling matters most now. Coastal and summer conditions produce much more (show the compare tab).
- **"Isn't AWG water carbon-heavy?"** — Yes, and we show it. Nafah lowers kWh per liter and targets AWGs at *backup* supply where the alternative is over-pumping or trucking.
- **"What if the internet is down?"** — The dashboard falls back to a labelled cached capture; the copilot falls back to a rule-based plan; alerts never fire from sample data.
