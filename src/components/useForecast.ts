"use client";

import { useEffect, useState } from "react";
import type { ApiForecast } from "@/lib/api-types";

export type ForecastQuery = { site: string } | { lat: number; lon: number };

export function queryString(q: ForecastQuery): string {
  return "site" in q ? `site=${encodeURIComponent(q.site)}` : `lat=${q.lat}&lon=${q.lon}`;
}

export function useForecast(q: ForecastQuery) {
  const qs = queryString(q);
  const [data, setData] = useState<ApiForecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/forecast?${qs}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
        return body as ApiForecast;
      })
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [qs]);

  return { data, error, loading };
}
