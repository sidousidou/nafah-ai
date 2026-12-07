/**
 * Replace data/sample-liwa.json with a REAL Open-Meteo capture for Liwa.
 * Run before the demo day so the offline fallback is recorded data:
 *   npm run cache:sample
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { airQualityUrl, forecastUrl, mergeOpenMeteo } from "../src/lib/data/openMeteo";
import { DEFAULT_SITE } from "../src/lib/locations";

async function main() {
  const { lat, lon, nameEn } = DEFAULT_SITE;
  const [f, a] = await Promise.all([fetch(forecastUrl(lat, lon, 2)), fetch(airQualityUrl(lat, lon, 2))]);
  if (!f.ok) throw new Error(`Forecast HTTP ${f.status}`);
  const hours = mergeOpenMeteo(await f.json(), a.ok ? await a.json() : null);
  const out = {
    kind: "recorded",
    site: nameEn,
    capturedAt: new Date().toISOString(),
    note: "Recorded Open-Meteo forecast, used only when the live API is unavailable.",
    hours,
  };
  const path = join(process.cwd(), "data", "sample-liwa.json");
  writeFileSync(path, JSON.stringify(out, null, 2));
  console.log(`Saved ${hours.length} hours for ${nameEn} → ${path}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
