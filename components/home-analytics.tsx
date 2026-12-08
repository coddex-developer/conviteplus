"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import { useEffect, useRef, useState } from "react";
import { createGoogleTagQueue } from "@/lib/marketing/google-tag-queue";

type Choice = { analytics: boolean; marketing: boolean; version: 2; savedAt: number; providers: string };
type PublicMarketing = { googleAdsId: string; metaPixelId: string; googleTrackInviteClick: boolean; metaTrackInviteClick: boolean };
type Pixel = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; push?: Pixel; loaded?: boolean; version?: string };
type TrackingWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; fbq?: Pixel; _fbq?: Pixel };
const key = "conviteplus_cookie_consent_v2";
const maxAge = 180 * 24 * 60 * 60 * 1000;
const disabled = { googleAdsId: "", metaPixelId: "", googleTrackInviteClick: false, metaTrackInviteClick: false };
const consent = (analytics: boolean, marketing: boolean) => ({
  analytics_storage: analytics ? "granted" : "denied",
  ad_storage: marketing ? "granted" : "denied",
  ad_user_data: marketing ? "granted" : "denied",
  ad_personalization: marketing ? "granted" : "denied",
});

function storedChoice(): Choice | null {
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? "null") as Choice | null;
    return c?.version === 2 && typeof c.analytics === "boolean" && typeof c.marketing === "boolean" && typeof c.providers === "string" &&
      Number.isFinite(c.savedAt) && c.savedAt <= Date.now() && Date.now() - c.savedAt < maxAge ? c : null;
  } catch { return null; }
}

function safeHome() {
  if (window.location.pathname !== "/" || window.location.hash) return false;
  const allowed = /^(utm_(source|medium|campaign|content|term|id)|gclid|gbraid|wbraid|fbclid)$/;
  for (const [name, value] of new URL(window.location.href).searchParams) {
    if (!allowed.test(name) || !/^[a-zA-Z0-9_. -]{1,200}$/.test(value)) return false;
  }
  try {
    if (document.referrer) {
      const ref = new URL(document.referrer);
      if (ref.origin === window.location.origin && (ref.pathname !== "/" || ref.search || ref.hash)) return false;
      if (ref.origin !== window.location.origin && (ref.pathname !== "/" || ref.search || ref.hash)) return false;
    }
  } catch { return false; }
  return true;
}

function script(id: string, src: string) {
  if (document.getElementById(id)) return;
  const node = document.createElement("script");
  node.id = id;
  node.async = true;
  node.src = src;
  document.head.appendChild(node);
}

function revoke(w: TrackingWindow, measurementId?: string) {
  w.gtag?.("consent", "update", consent(false, false));
  if (measurementId) (w as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = true;
  w.fbq?.("consent", "revoke");
}

function clearOptionalCookies(analytics: boolean, marketing: boolean) {
  const prefixes = [...(!analytics ? ["_ga", "_gid", "_gat"] : []), ...(!marketing ? ["_gcl", "_fbp", "_fbc"] : [])];
  const parts = location.hostname.split(".");
  const domains = ["", location.hostname, ...parts.slice(0, -1).map((_, i) => "." + parts.slice(i).join("."))];
  for (const name of document.cookie.split(";").map(row => row.trim().split("=")[0])) {
    if (!prefixes.some(prefix => name === prefix || name.startsWith(prefix + "_"))) continue;
    for (const domain of domains) document.cookie = name + "=; Max-Age=0; Path=/; SameSite=Lax" + (domain ? "; Domain=" + domain : "");
  }
}

export function HomeAnalytics({ measurementId }: { measurementId?: string }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [config, setConfig] = useState<PublicMarketing | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const initialized = useRef(false);
  const ga = /^G-[A-Z0-9]+$/.test(measurementId ?? "") ? measurementId! : "";
  const aw = config && /^AW-\d{5,20}$/.test(config.googleAdsId) ? config.googleAdsId : "";
  const pixel = config && /^\d{5,25}$/.test(config.metaPixelId) ? config.metaPixelId : "";
  const available = !!(ga || aw || pixel);
  const providers = [ga, aw, pixel].join("|");
  const validChoice = choice?.providers === providers ? choice : null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = storedChoice();
      setChoice(saved);
      setAnalytics(saved?.analytics ?? false);
      setMarketing(saved?.marketing ?? false);
      setReady(true);
    }, 0);
    const controller = new AbortController();
    fetch("/api/public/marketing", { cache: "no-store", signal: controller.signal })
      .then(async response => response.ok ? response.json() : disabled)
      .then(data => { if (!controller.signal.aborted) setConfig({
        googleAdsId: typeof data.googleAdsId === "string" ? data.googleAdsId : "",
        metaPixelId: typeof data.metaPixelId === "string" ? data.metaPixelId : "",
        googleTrackInviteClick: data.googleTrackInviteClick === true,
        metaTrackInviteClick: data.metaTrackInviteClick === true,
      }); })
      .catch(() => { if (!controller.signal.aborted) setConfig(disabled); });
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, []);

  useEffect(() => {
    if (!ready || !config || !validChoice || !available || !safeHome()) return;
    const allowAnalytics = Boolean(ga && validChoice.analytics);
    const allowMarketing = Boolean((aw || pixel) && validChoice.marketing);
    if (!allowAnalytics && !allowMarketing) return;
    const w = window as TrackingWindow;
    const page = new URL("/", window.location.origin);
    const current = new URL(window.location.href);
    for (const name of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"]) {
      const value = current.searchParams.get(name);
      if (value) page.searchParams.set(name, value);
    }
    const referrer = document.referrer ? new URL(document.referrer).origin : "";
    if (allowAnalytics || (allowMarketing && aw)) {
      w.dataLayer ??= [];
      w.gtag ??= createGoogleTagQueue(w.dataLayer);
      if (!initialized.current) {
        w.gtag("consent", "default", consent(false, false));
        w.gtag("set", "ads_data_redaction", true);
        w.gtag("set", "url_passthrough", false);
        w.gtag("js", new Date());
      }
      w.gtag("consent", "update", consent(allowAnalytics, allowMarketing && !!aw));
      if (ga) (w as unknown as Record<string, unknown>)[`ga-disable-${ga}`] = !allowAnalytics;
      if (!initialized.current) {
        if (allowAnalytics) {
          w.gtag("config", ga, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: page.href, page_referrer: referrer });
          w.gtag("event", "page_view", { send_to: ga, page_location: page.href, page_referrer: referrer, page_title: document.title });
        }
        if (allowMarketing && aw) w.gtag("config", aw, { page_location: current.href, page_referrer: referrer });
        script("cp-google-tag", "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(allowAnalytics ? ga : aw));
      }
    }
    if (allowMarketing && pixel) {
      if (!w.fbq) {
        const fn = function (...args: unknown[]) {
          if (fn.callMethod) fn.callMethod(...args);
          else fn.queue.push(args);
        } as Pixel;
        fn.push = fn;
        fn.loaded = true;
        fn.version = "2.0";
        fn.queue = [];
        w.fbq = w._fbq = fn;
      }
      w.fbq("consent", "grant");
      if (!initialized.current) {
        w.fbq("set", "autoConfig", false, pixel);
        w.fbq("init", pixel);
        w.fbq("trackSingle", pixel, "PageView");
        script("cp-meta-pixel", "https://connect.facebook.net/en_US/fbevents.js");
      }
    }
    initialized.current = true;

    const onClick = (event: MouseEvent) => {
      if (location.pathname !== "/") return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") as HTMLAnchorElement | null : null;
      if (!link) return;
      if (link.hasAttribute("data-home-cta")) {
        if (allowAnalytics) w.gtag?.("event", "home_create_invite_click", { send_to: ga, page_location: page.href, page_referrer: referrer });
        if (allowMarketing) {
          if (aw && config.googleTrackInviteClick) w.gtag?.("event", "home_create_invite_click", { send_to: aw, page_location: current.href });
          if (pixel && config.metaTrackInviteClick) w.fbq?.("trackSingleCustom", pixel, "HomeCreateInviteClick");
        }
      }
      // Keep vendor scripts in the public document, not the authenticated SPA.
      const target = new URL(link.href, location.href);
      if (target.origin === location.origin && target.pathname !== "/" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0 && (!link.target || link.target === "_self") && !link.hasAttribute("download")) {
        event.preventDefault();
        event.stopPropagation();
        location.assign(target.href);
      }
    };
    const onHide = () => revoke(w, ga);
    const onRestore = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    const onPop = () => { if (location.pathname !== "/") { revoke(w, ga); location.reload(); } };
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) { revoke(w, ga); location.reload(); } };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onRestore);
    window.addEventListener("popstate", onPop);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onRestore);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("storage", onStorage);
      revoke(w, ga);
    };
  }, [ready, config, validChoice, available, ga, aw, pixel]);

  function save(a: boolean, m: boolean) {
    const next: Choice = { version: 2, analytics: Boolean(ga && a), marketing: Boolean((aw || pixel) && m), savedAt: Date.now(), providers };
    revoke(window as TrackingWindow, ga);
    clearOptionalCookies(next.analytics, next.marketing);
    let persisted = false;
    try { localStorage.setItem(key, JSON.stringify(next)); persisted = true; } catch {}
    if (initialized.current && persisted) { location.reload(); return; }
    setChoice(next);
    setAnalytics(next.analytics);
    setMarketing(next.marketing);
    setEditing(false);
  }

  if (!ready || !config || !available) return null;
  const show = validChoice === null || editing;
  return <div className="mx-auto max-w-7xl px-4 pb-4 text-sm text-app-ink-muted">
    {show ? <section aria-label="Preferências de cookies" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[75dvh] max-w-2xl space-y-3 overflow-y-auto rounded-app-xl border border-app-line bg-app-surface p-4 shadow-app-lg sm:p-5">
      <h2 className="font-heading text-lg font-semibold text-app-ink">Suas preferências de cookies</h2>
      <p>Usamos tecnologias essenciais para o site funcionar. Com sua autorização, também podemos medir acessos e mostrar anúncios do ConvitePlus no Google, Facebook e Instagram, conforme os serviços ativos.</p>
      <div className="space-y-2">
        <p className="text-xs"><strong>Essenciais:</strong> necessários para o funcionamento e segurança do site.</p>
        {ga && <label className="flex items-start gap-2"><ControlInput type="checkbox" checked={validChoice || editing ? analytics : false} onChange={e => { if (!validChoice && !editing) { setMarketing(false); setEditing(true); } setAnalytics(e.target.checked); }} /><span><strong>Análise de visitas (Google Analytics)</strong><br />Entender acessos e melhorar o site.</span></label>}
        {(aw || pixel) && <label className="flex items-start gap-2"><ControlInput type="checkbox" checked={validChoice || editing ? marketing : false} onChange={e => { if (!validChoice && !editing) { setAnalytics(false); setEditing(true); } setMarketing(e.target.checked); }} /><span><strong>Publicidade personalizada</strong><br />Permitir que {aw && pixel ? "Google e Meta" : aw ? "Google" : "Meta"} registrem sua visita e usem essa informação para anúncios e públicos de remarketing.</span></label>}
      </div>
      <p className="text-xs">As categorias opcionais são independentes. Você pode recusar ou mudar sua escolha a qualquer momento, sem impedir o uso do site. <a href="/privacidade" className="underline">Privacidade e cookies</a>.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <ControlButton type="button" className="rounded-lg border border-app-line px-3 py-2 font-semibold" onClick={() => save(false, false)}>Recusar opcionais</ControlButton>
        <ControlButton type="button" className="rounded-lg border border-app-line px-3 py-2 font-semibold" onClick={() => save(validChoice || editing ? analytics : false, validChoice || editing ? marketing : false)}>Salvar escolhas</ControlButton>
        <ControlButton type="button" className="rounded-lg bg-app-brand px-3 py-2 font-semibold text-app-brand-fg" onClick={() => save(true, true)}>Aceitar todos</ControlButton>
      </div>
    </section> : <ControlButton type="button" className="underline" onClick={() => { setAnalytics(validChoice?.analytics ?? false); setMarketing(validChoice?.marketing ?? false); setEditing(true); }}>Preferências de cookies</ControlButton>}
  </div>;
}
