"use client";

import { useEffect, useState } from "react";

type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
const consentKey = "conviteplus_analytics_consent_v1";

export function HomeAnalytics({ measurementId }: { measurementId?: string }) {
  const [choice, setChoice] = useState<"accept" | "reject" | null>(null);
  const [ready, setReady] = useState(false);
  const enabled = /^G-[A-Z0-9]+$/.test(measurementId ?? "");
  useEffect(() => {
    if (!enabled) return;
    try {
      const saved = localStorage.getItem(consentKey);
      if (saved === "accept" || saved === "reject") setChoice(saved);
    } catch {}
    setReady(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !measurementId || !ready) return;
    const w = window as AnalyticsWindow;
    const flags = w as unknown as Record<string, unknown>;
    flags[`ga-disable-${measurementId}`] = choice !== "accept";
    if (choice !== "accept") {
      w.gtag?.("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      return;
    }
    w.dataLayer ??= [];
    w.gtag ??= function () { w.dataLayer!.push(arguments); };
    w.gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    w.gtag("consent", "update", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    if (!document.getElementById("cp-ga4")) {
      w.gtag("js", new Date());
      w.gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
      const script = document.createElement("script");
      script.id = "cp-ga4";
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
      document.head.appendChild(script);
    }
    const page = new URL("/", window.location.origin);
    const current = new URL(window.location.href);
    for (const key of ["utm_source", "utm_medium", "utm_campaign"]) {
      const value = current.searchParams.get(key);
      if (value && /^[a-zA-Z0-9_. -]{1,100}$/.test(value)) page.searchParams.set(key, value);
    }
    let referrer = "";
    try { referrer = document.referrer ? new URL(document.referrer).origin : ""; } catch {}
    w.gtag("event", "page_view", { page_location: page.href, page_referrer: referrer, page_title: document.title });
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[data-home-cta]") : null;
      if (link) w.gtag?.("event", "home_create_invite_click", { page_location: page.href, page_referrer: referrer });
    };
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("click", click);
      flags[`ga-disable-${measurementId}`] = true;
    };
  }, [choice, enabled, measurementId, ready]);

  function choose(value: "accept" | "reject") {
    try { localStorage.setItem(consentKey, value); } catch {}
    setChoice(value);
  }

  if (!enabled || !ready) return null;
  return <div className="mx-auto max-w-7xl px-4 pb-4 text-sm text-app-ink-muted">
    {choice === null ? <section aria-label="Preferências de análise" className="rounded-app-xl border border-app-line bg-app-surface p-4">
      <p>Podemos usar o Google Analytics para entender visitas e melhorar o ConvitePlus? A medição é opcional e não impede o uso do site.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="rounded-lg border border-app-line px-4 py-2 font-semibold" onClick={() => choose("reject")}>Recusar</button>
        <button type="button" className="rounded-lg bg-app-brand px-4 py-2 font-semibold text-app-brand-fg" onClick={() => choose("accept")}>Aceitar análise</button>
      </div>
    </section> : <button type="button" className="underline" onClick={() => { setChoice(null); try { localStorage.removeItem(consentKey); } catch {} }}>Preferências de análise</button>}
  </div>;
}
