/** Public base URL for links in messages (unsubscribe). */
export function appUrl(env: Record<string, string | undefined>, fallbackOrigin?: string): string | null {
  if (env.APP_URL) return env.APP_URL.replace(/\/$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return fallbackOrigin ?? null;
}

export function unsubscribeLink(base: string | null, id: string, token: string): string | null {
  return base ? `${base}/api/unsubscribe?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}` : null;
}
