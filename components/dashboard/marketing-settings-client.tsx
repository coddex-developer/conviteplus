"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MarketingSettings } from "@/lib/marketing-settings";

export function MarketingSettingsClient({ initial }: { initial: MarketingSettings }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  function patch<K extends keyof MarketingSettings>(key: K, value: MarketingSettings[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/marketing", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const result = await response.json() as { saved?: boolean; message?: string };
      if (!response.ok || !result.saved) throw new Error(result.message || "Não foi possível salvar.");
      setSaved(draft);
      toast.success("Configurações de remarketing salvas");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao salvar."); }
    finally { setBusy(false); }
  }
  const inputClass = "block w-full rounded-lg border border-app-line bg-app-surface p-3 text-sm";
  return <form onSubmit={save} className="space-y-4">
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-lg font-semibold">Google Ads</h2><span className="text-xs text-app-ink-muted">{saved.googleEnabled ? "Ativado no site" : "Desativado"}</span></div>
        <p className="text-sm text-app-ink-muted">Remarketing na Pesquisa, YouTube e Rede de Display, conforme a campanha.</p>
        <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={draft.googleEnabled} disabled={busy} onChange={e => patch("googleEnabled", e.target.checked)} /> Ativar Google Ads</label>
        <label className="block space-y-1 text-sm"><span>ID da tag de publicidade</span><input className={inputClass} placeholder="AW-123456789" value={draft.googleAdsId} pattern="AW-[0-9]{5,20}" maxLength={23} required={draft.googleEnabled} disabled={busy} onChange={e => patch("googleAdsId", e.target.value)} /></label>
        <a href="https://ads.google.com/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-app-brand-ink underline">Abrir Google Ads</a>
      </section>
      <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-lg font-semibold">Meta Pixel</h2><span className="text-xs text-app-ink-muted">{saved.metaEnabled ? "Ativado no site" : "Desativado"}</span></div>
        <p className="text-sm text-app-ink-muted">Públicos de visitantes para campanhas no Instagram e Facebook.</p>
        <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={draft.metaEnabled} disabled={busy} onChange={e => patch("metaEnabled", e.target.checked)} /> Ativar Meta Pixel</label>
        <label className="block space-y-1 text-sm"><span>ID do Pixel ou conjunto de dados web</span><input className={inputClass} placeholder="ID numérico" inputMode="numeric" pattern="[0-9]{5,25}" value={draft.metaPixelId} maxLength={25} required={draft.metaEnabled} disabled={busy} onChange={e => patch("metaPixelId", e.target.value)} /></label>
        <a href="https://business.facebook.com/events_manager2/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-app-brand-ink underline">Abrir Gerenciador de Eventos</a>
      </section>
    </div>
    <section className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-5">
      <h2 className="font-heading text-lg font-semibold">Eventos e consentimento</h2>
      <p className="text-sm text-app-ink-muted">Visitas à home são registradas apenas após autorização de publicidade. Convites, checkout e áreas privadas não são rastreados por esta integração.</p>
      <label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={draft.trackInviteClick} disabled={busy} onChange={e => patch("trackInviteClick", e.target.checked)} /> Medir interesse em criar convite (clique no botão)</label>
      <p className="text-xs text-app-ink-muted">O clique não representa cadastro concluído nem compra. IDs salvos não comprovam que a plataforma está recebendo eventos: valide nos diagnósticos externos.</p>
    </section>
    <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar configurações"}</Button>
  </form>;
}
