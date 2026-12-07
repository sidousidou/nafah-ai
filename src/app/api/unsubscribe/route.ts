/**
 * /api/unsubscribe?id=…&t=…
 * GET shows a confirm button (link previews in mail/WhatsApp must not unsubscribe people);
 * POST (the button) removes the subscriber.
 */
import { type NextRequest } from "next/server";
import { getSubscriber, removeSubscriber } from "@/lib/subscribers";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, en: string, ar: string, extra = "", status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1114;color:#e6edef;font:16px/1.6 system-ui,sans-serif}
.c{max-width:440px;padding:32px;border:1px solid #20333a;border-radius:20px;background:#101a1e;text-align:center}
h1{font-size:22px;margin:0 0 8px}p{margin:6px 0;color:#9fb0b6}a{color:#7fe0d6}
button{margin-top:16px;padding:12px 22px;border:0;border-radius:12px;background:#1fa79a;color:#04201c;font-weight:700;font-size:16px;cursor:pointer}</style></head>
<body><div class="c"><h1>${title}</h1><p>${en}</p><p dir="rtl">${ar}</p>${extra}<p><a href="/">Nafah AI</a></p></div></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function check(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const sub = id ? await getSubscriber(id, process.env).catch(() => null) : null;
  return sub && sub.token === t ? { id, t } : null;
}

const invalid = () =>
  page("Link not valid", "This link has expired or was already used.", "انتهت صلاحية هذا الرابط أو تم استخدامه مسبقاً.", "", 404);

export async function GET(req: NextRequest) {
  const ok = await check(req);
  if (!ok) return invalid();
  const action = `/api/unsubscribe?id=${encodeURIComponent(ok.id)}&t=${encodeURIComponent(ok.t)}`;
  return page(
    "Stop Nafah alerts?",
    "You will no longer get dust warnings or harvest-window messages.",
    "لن تصلك تحذيرات الغبار أو رسائل نوافذ الحصاد بعد الآن.",
    `<form method="post" action="${esc(action)}"><button type="submit">Unsubscribe · إلغاء الاشتراك</button></form>`,
  );
}

export async function POST(req: NextRequest) {
  const ok = await check(req);
  if (!ok) return invalid();
  await removeSubscriber(ok.id, process.env);
  return page("You're unsubscribed ✓", "You will not receive Nafah AI alerts any more.", "لن تصلك تنبيهات نفح بعد الآن.");
}
