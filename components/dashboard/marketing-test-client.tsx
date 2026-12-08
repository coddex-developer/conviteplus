"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createGoogleTagQueue } from "@/lib/marketing/google-tag-queue";
import type { MarketingProvider } from "@/lib/marketing-settings";
type Pixel = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; push?: Pixel; loaded?: boolean; version?: string };
type TestWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; fbq?: Pixel; _fbq?: Pixel };

export function MarketingTestClient({ provider, id, expiresAt }: { provider: MarketingProvider; id: string; expiresAt: number }) {
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "error" | "expired">("idle");
  function send() {
    if (Date.now() > expiresAt) { setStatus("expired"); return; }
    if (status !== "idle") return;
    setStatus("loading");
    const w = window as TestWindow;
    const node = document.createElement("script");
    node.async = true;
    node.referrerPolicy = "no-referrer";
    node.onload = () => setStatus("loaded");
    node.onerror = () => setStatus("error");
    if (provider === "google-ads") {
      w.dataLayer ??= [];
      w.gtag ??= createGoogleTagQueue(w.dataLayer);
      w.gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      w.gtag("consent", "update", { analytics_storage: "denied", ad_storage: "granted", ad_user_data: "granted", ad_personalization: "granted" });
      w.gtag("js", new Date());
      w.gtag("config", id, { send_page_view: false, page_location: location.origin + location.pathname, page_referrer: "" });
      w.gtag("event", "conviteplus_integration_test", { send_to: id, page_location: location.origin + location.pathname });
      node.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
    } else {
      if (!w.fbq) {
        const fn = function (...args: unknown[]) { if (fn.callMethod) fn.callMethod(...args); else fn.queue.push(args); } as Pixel;
        fn.push = fn; fn.queue = []; fn.loaded = true; fn.version = "2.0"; w.fbq = w._fbq = fn;
      }
      w.fbq("consent", "grant");
      w.fbq("set", "autoConfig", false, id);
      w.fbq("init", id);
      w.fbq("trackSingleCustom", id, "ConvitePlusIntegrationTest");
      node.src = "https://connect.facebook.net/en_US/fbevents.js";
    }
    document.head.appendChild(node);
  }
  return <div className="space-y-4">
    <p>Este teste envia um evento de publicidade ao provedor selecionado, usando seu navegador. Não há compra nem informações de clientes neste evento.</p>
    <p>Ao clicar, você autoriza o envio para este teste. Ele não altera a escolha de cookies dos visitantes.</p>
    <Button onClick={send} disabled={status !== "idle"}>Enviar evento de teste</Button>
    {status === "loading" && <p role="status">Carregando a tag…</p>}
    {status === "loaded" && <p role="status">Script carregado. Confira o evento no diagnóstico externo; este resultado não comprova recebimento.</p>}
    {status === "error" && <p role="alert">A tag não carregou. Confira bloqueadores e conexão e recarregue para repetir.</p>}
    {status === "expired" && <p role="alert">Teste expirado. Prepare um novo teste no administrador.</p>}
    <p className="text-sm text-app-ink-muted">Feche esta aba ao terminar e volte ao painel administrativo.</p>
  </div>;
}
