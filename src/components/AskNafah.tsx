"use client";

/** Floating "Ask Nafah" chat — grounded in the selected site's live forecast. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DictKey } from "@/lib/i18n";
import { useLang } from "./LangProvider";

type Msg = { role: "user" | "assistant"; text: string; author?: string };
const SUGGEST: DictKey[] = ["askQ1", "askQ2", "askQ3"];

export default function AskNafah({ site, siteLabel }: { site: string; siteLabel: string }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMsgs([]), [site]);
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [msgs, busy]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history = msgs.map(({ role, text }) => ({ role, text }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setQ("");
    setBusy(true);
    try {
      const r = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site, question, lang, history }),
      });
      const b = await r.json();
      setMsgs((m) => [...m, { role: "assistant", text: b.answer ?? t("err_generic"), author: b.author }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: t("err_generic") }]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(q);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="fixed bottom-5 end-5 z-40 flex items-center gap-2 rounded-full bg-water-500 px-5 py-3 text-sm font-semibold text-night-950 shadow-soft transition hover:scale-[1.03] print:hidden"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 3C7 3 3 6.6 3 11c0 2.4 1.2 4.5 3 6l-1 4 4.2-2.2c.9.2 1.8.2 2.8.2 5 0 9-3.6 9-8s-4-8-9-8Z" fill="currentColor" />
        </svg>
        {open ? t("askClose") : t("askOpen")}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label={t("askOpen")}
          className="rise fixed bottom-20 end-5 z-40 flex h-[min(560px,75vh)] w-[min(400px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl border border-night-700 bg-night-900 shadow-soft print:hidden"
        >
          <header className="border-b border-night-700 px-5 py-4">
            <h2 className="text-2xl leading-none text-white">{t("askOpen")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("askSub", { site: siteLabel })}</p>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-slate-400">{t("askHint")}</p>
                {SUGGEST.map((k) => (
                  <button key={k} type="button" onClick={() => ask(t(k))} className="block w-full rounded-2xl border border-night-700 px-4 py-2.5 text-start text-sm text-slate-200 transition hover:border-water-500">
                    {t(k)}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div
                  dir="auto"
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-water-500 text-night-950" : "border border-night-700 bg-night-950/60 text-slate-200"
                  }`}
                >
                  {m.text}
                  {m.role === "assistant" && m.author && (
                    <span className="mt-1 block text-[10px] uppercase tracking-wider text-slate-500">
                      {m.author === "claude" ? "Claude" : t("askRules")} · {t("modelled")}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {busy && <div className="h-9 w-20 animate-pulse rounded-2xl bg-night-800" />}
          </div>

          <form onSubmit={submit} className="flex gap-2 border-t border-night-700 p-3">
            <input
              className="input py-2.5"
              dir="auto"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("askPlaceholder")}
              maxLength={500}
              aria-label={t("askPlaceholder")}
            />
            <button type="submit" disabled={busy || !q.trim()} className="rounded-xl bg-water-500 px-4 text-sm font-semibold text-night-950 disabled:opacity-40">
              {t("askSend")}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
