"use client";

import { ControlInput, ControlSelect } from "@/components/ui/controls";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function CampaignLinkBuilder({ origin }: { origin: string | null }) {
  const [source, setSource] = useState("google");
  const [campaign, setCampaign] = useState("");
  const medium = source === "google" ? "cpc" : "paid_social";
  const clean = campaign.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  const url = origin && clean ? new URL("/?" + new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: clean }), origin).href : "";
  return <div className="mt-4 space-y-3 border-t border-app-line pt-4">
    <h4 className="font-semibold">Gerar link para anúncio</h4>
    <p className="text-xs text-app-ink-muted">Use o link como destino da campanha. Não inclua nomes, e-mails ou dados pessoais no nome da campanha.</p>
    {!origin ? <p className="text-sm text-app-ink-muted">Configure PUBLIC_APP_URL para gerar links no domínio oficial.</p> : <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm"><span>Canal</span><ControlSelect className="block w-full rounded-lg border border-app-line bg-app-surface p-2" value={source} onChange={e => setSource(e.target.value)}><option value="google">Google Ads</option><option value="instagram">Instagram Ads</option><option value="facebook">Facebook Ads</option></ControlSelect></label>
        <label className="space-y-1 text-sm"><span>Nome da campanha</span><ControlInput className="block w-full rounded-lg border border-app-line bg-app-surface p-2" maxLength={80} placeholder="convites-casamento" value={campaign} onChange={e => setCampaign(e.target.value)} /></label>
      </div>
      {url && <div className="flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all text-xs">{url}</code><Button type="button" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(url); toast.success("Link copiado"); } catch { toast.error("Não foi possível copiar. Selecione o link manualmente."); } }}>Copiar link</Button></div>}
    </>}
  </div>;
}
