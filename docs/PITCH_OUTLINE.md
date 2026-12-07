# Nafah AI — 6-slide pitch outline
Built around Track 1's three questions. One idea per slide; screenshots from the live app.

### 1 · Water at risk in Al Dhafra
- **Headline:** "Liwa's farms are drinking their own future."
- Groundwater beneath Liwa's farms is brackish and over-drawn; pumping raises soil salinity. Remote farms and desert camps truck water in.
- *Add one sourced figure* on Abu Dhabi groundwater depletion or salinity (e.g. from the Environment Agency – Abu Dhabi) — cite it on the slide.

### 2 · The threat we can fix
- **Headline:** "Backup water machines run blind."
- AWGs on fixed timers: run in dry hours (energy per liter climbs steeply below ~30 % RH), idle in humid nights, clog in dust storms.
- Visual: one hourly strip — "timer: on 24/7" vs Nafah's full / reduced / standby.

### 3 · Nafah AI
- **Headline:** "Hyper-local forecasts tell each unit when the air holds water."
- Open-Meteo weather + dust → psychrometric engine (dew point, absolute humidity, coil limit) → hourly plan, best window, filter alerts.
- Claude copilot writes the operator plan in English and Arabic; open API for controllers.
- Visual: architecture — Forecast → Engine → Dashboard / Copilot / API / WhatsApp alerts.

### 4 · Live demo
- Liwa vs Ruwais compare → copilot in Arabic → dust alert on a phone.
- Backup: screenshots in case of connectivity issues.

### 5 · Evidence of impact (modelled)
- **Headline:** "Every liter delivered is a liter not pumped."
- Impact panel for a 10-farm Liwa pilot: groundwater offset / month, kWh and AED saved for the same water, truck trips and CO₂ avoided.
- Honesty line: AWG water's energy cost per liter, and that Nafah lowers it.
- Footnote: modelled from forecasts; assumptions listed; calibration is pilot step 1.

### 6 · Pilot with Ma Hawa & Liwa farms
- **Ask:** a 3-month pilot — 5–10 Ma Hawa units on Liwa farms, read-only access to unit logs.
- **Pilot milestones:** month 1 calibrate the model on real logs · month 2 run Nafah schedules on half the units (A/B) · month 3 report measured kWh/L, liters and filter downtime.
- **Business model:** SaaS per unit per month for operators; API tiers for manufacturers to embed in controllers.
- **Team & contact.**
