"use client";

/** Sign-up form: site, channel (WhatsApp / SMS / email), contact, alert types, consent. */
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { SITES } from "@/lib/locations";
import type { DictKey } from "@/lib/i18n";
import { useLang } from "./LangProvider";
import { useSiteName } from "./ui";

type Channel = "whatsapp" | "sms" | "email";
type Status = { mode: "mock" | "live"; storage: boolean; channels: Record<Channel, boolean> };

const CHANNELS: { id: Channel; key: DictKey; icon: string }[] = [
  { id: "whatsapp", key: "chWhatsapp", icon: "💬" },
  { id: "sms", key: "chSms", icon: "📱" },
  { id: "email", key: "chEmail", icon: "✉️" },
];

export default function AlertSignup({ defaultSite }: { defaultSite: string }) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const [status, setStatus] = useState<Status | null>(null);
  const [site, setSite] = useState(defaultSite === "custom" ? "liwa" : defaultSite);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [kinds, setKinds] = useState<("dust" | "window")[]>(["dust", "window"]);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // bot trap
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ masked: string; site: string; note: string } | null>(null);

  useEffect(() => {
    fetch("/api/subscribe")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const toggleKind = (k: "dust" | "window") => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!consent) return setError(t("err_consent"));
    if (!kinds.length) return setError(t("err_kinds"));
    setBusy(true);
    try {
      const r = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, site, channel, contact, kinds, lang, consent, website }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.ok) {
        const key = `err_${body.error}` as DictKey;
        setError(body.error && ["consent", "phone", "email", "kinds", "site", "channel", "storage"].includes(body.error) ? t(key) : t("err_generic"));
        return;
      }
      const note =
        body.mode === "mock" ? t("alWelcomeMock") : body.welcome?.sent ? t("alWelcomeSent") : t("alWelcomeFail", { error: body.welcome?.error ?? "" });
      setDone({ masked: body.masked, site, note });
    } catch {
      setError(t("err_generic"));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="mx-auto max-w-xl rounded-3xl border border-water-500/40 bg-night-900/90 p-8 text-center shadow-2xl shadow-black/30">
        <div className="text-5xl" aria-hidden>
          ✅
        </div>
        <h2 className="mt-3 text-2xl font-semibold text-white">{t("alDone")}</h2>
        <p className="mt-2 text-slate-300">
          {(() => {
            const [before, after = ""] = t("alDoneBody", { site: siteName(SITES.find((s) => s.id === done.site)!), contact: "\u0000" }).split("\u0000");
            return (
              <>
                {before}
                <span dir="ltr" className="font-semibold text-white">
                  {done.masked}
                </span>
                {after}
              </>
            );
          })()}
        </p>
        <p className="mt-1 text-sm text-slate-400">{done.note}</p>
        <button
          type="button"
          className="mt-6 rounded-xl border border-night-600 px-4 py-2 text-sm text-slate-200 hover:border-water-500"
          onClick={() => {
            setDone(null);
            setContact("");
            setConsent(false);
          }}
        >
          {t("alAnother")}
        </button>
      </section>
    );
  }

  const isPhone = channel !== "email";
  const notReady = status && status.mode === "live" && !status.channels[channel];

  return (
    <section className="mx-auto max-w-2xl rounded-3xl border border-night-700 bg-night-900/90 p-6 shadow-2xl shadow-black/30 sm:p-8">
      <h2 className="flex items-center gap-2 text-2xl font-semibold text-white">
        <span aria-hidden>🔔</span> {t("alTitle")}
      </h2>
      <p className="mt-2 text-slate-300">{t("alIntro")}</p>

      {status && !status.storage && (
        <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{t("alNoStorage")}</p>
      )}

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        {/* hidden bot trap */}
        <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("alName")}>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} />
          </Field>
          <Field label={t("alSite")}>
            <select className="input" value={site} onChange={(e) => setSite(e.target.value)}>
              {SITES.map((s) => (
                <option key={s.id} value={s.id}>
                  {siteName(s)} · {t(s.zone)}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-200">{t("alChannel")}</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {CHANNELS.map((c) => {
              const active = channel === c.id;
              const off = status && status.mode === "live" && !status.channels[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setChannel(c.id);
                    setContact("");
                  }}
                  className={`rounded-xl border px-3 py-3 text-sm transition ${
                    active ? "border-water-400 bg-water-500/15 text-white" : "border-night-600 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  <span aria-hidden className="block text-xl">
                    {c.icon}
                  </span>
                  {t(c.key)}
                  {off && <span className="block text-[10px] text-amber-300">{t("alNotReady")}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field label={isPhone ? t("alPhone") : t("alEmail")} hint={isPhone ? t("alPhoneHint") : undefined}>
          <input
            className="input text-start"
            dir="ltr"
            type={isPhone ? "tel" : "email"}
            inputMode={isPhone ? "tel" : "email"}
            autoComplete={isPhone ? "tel" : "email"}
            placeholder={isPhone ? "+971 50 123 4567" : "name@example.com"}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
          />
        </Field>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-200">{t("alKinds")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check checked={kinds.includes("dust")} onChange={() => toggleKind("dust")} label={`⚠ ${t("kindDust")}`} />
            <Check checked={kinds.includes("window")} onChange={() => toggleKind("window")} label={`💧 ${t("kindWindow")}`} />
          </div>
        </fieldset>

        <Check checked={consent} onChange={() => setConsent((c) => !c)} label={t("alConsent")} small />

        {error && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-200">
            {error}
          </p>
        )}
        {notReady && <p className="text-xs text-amber-300">{t(CHANNELS.find((c) => c.id === channel)!.key)} — {t("alNotReady")}</p>}

        <button
          type="submit"
          disabled={busy || (status ? !status.storage : false)}
          className="w-full rounded-xl bg-water-500 px-4 py-3 text-base font-semibold text-night-950 shadow-lg shadow-water-500/20 transition hover:bg-water-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? t("alSending") : t("alSubmit")}
        </button>
        <p className="text-center text-xs text-slate-500">🔒 {t("alPrivacy")}</p>
      </form>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function Check({ checked, onChange, label, small = false }: { checked: boolean; onChange: () => void; label: string; small?: boolean }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition ${
        checked ? "border-water-500/60 bg-water-500/10" : "border-night-600 hover:border-slate-500"
      }`}
    >
      <input type="checkbox" checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 accent-[#1fa79a]" />
      <span className={small ? "text-xs leading-relaxed text-slate-300" : "text-sm text-slate-200"}>{label}</span>
    </label>
  );
}
