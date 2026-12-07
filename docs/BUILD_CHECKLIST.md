# Build-phase checklist (1–19 Dec 2026)

The hackathon site lists **two check-ins and two pass/fail deadlines** in the build phase but not their dates. **Fill in the dates from the organiser's emails**, then work backwards.

| Milestone | Date (fill in) | Must be true |
|---|---|---|
| Check-in 1 | ____ | App deployed with live Liwa data |
| Pass/fail 1 | ____ | Working prototype reviewed |
| Check-in 2 | ____ | Copilot + Impact panel working |
| Pass/fail 2 | ____ | Final submission (by 19 Dec) |
| Demo day (Track 1) | **27 Dec** | Top 10 present in Mezaira'a, Liwa |

## Before check-in 1 — "it runs, live"
- [ ] Registration confirmed with contact@tatweerhackathon.com (team of 1–5).
- [ ] `npm install && npm test` passes locally (42 tests).
- [ ] `npm run cache:sample` → `data/sample-liwa.json` is a **recorded** Liwa capture (badge no longer says "Illustrative").
- [ ] Deployed to Vercel; dashboard shows **Live · Open-Meteo** for all four sites.
- [ ] Inland vs coastal tab loads Liwa and Ruwais.

## Before pass/fail 1 — "the core works"
- [ ] `ANTHROPIC_API_KEY` set on Vercel; copilot says "Written by Claude", not "Rule-based".
- [ ] Arabic toggle reviewed by a native speaker on every screen (fix wording in `src/lib/i18n.ts`).
- [ ] Physics constants sanity-checked; if Ma Hawa shares a datasheet, update `src/lib/config/awg.ts`.

## Before check-in 2 — "the evidence is credible"
- [ ] Impact assumptions replaced with sourced UAE figures (grid emission factor, tariff, tanker size, trip distance); sources noted in the README.
- [ ] CSV opens cleanly in Excel (Arabic intact); Print → PDF fits on A4 in both languages.
- [ ] `/api/v1/forecast?site=liwa` works and matches `/openapi.json`.

## Before final submission (pass/fail 2, by 19 Dec)
- [ ] `CRON_SECRET`, `ALERT_SITES`, Twilio WhatsApp sandbox or Resend set; `?dryRun=1` preview checked; one real test message received; `ALERTS_MODE=live` only after that.
- [ ] Vercel plan supports the two daily cron runs in `vercel.json` (otherwise keep one).
- [ ] README final: Protect / Threat / Evidence, assumptions, limits, data sources.
- [ ] Demo video (backup) recorded following `docs/DEMO_SCRIPT.md`.

## Demo week (20–27 Dec)
- [ ] Slides from `docs/PITCH_OUTLINE.md` with live screenshots and one sourced groundwater figure.
- [ ] Rehearse to 2:45; prepare answers to the judge questions in the demo script.
- [ ] Night before: `npm run cache:sample` again, redeploy, test on venue-like mobile hotspot.
