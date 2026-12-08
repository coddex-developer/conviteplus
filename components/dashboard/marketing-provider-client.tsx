"use client";

import { ControlInput } from "@/components/ui/controls";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MarketingProviderLogo } from "@/components/dashboard/marketing-provider-logo";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import type { MarketingProvider, ProviderSettings } from "@/lib/marketing-settings";

export function MarketingProviderClient({ provider, initial }: { provider: MarketingProvider; initial: ProviderSettings }) {
  const info = providerInfo[provider];
  const [saved, setSaved] = useState(initial);
  const [id, setId] = useState(initial.id);
  const [track, setTrack] = useState(initial.trackInviteClick);
  const [editing, setEditing] = useState(!initial.id);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  async function request(action: Record<string, unknown>) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/marketing", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider, ...action }) });
      const data = await response.json() as { settings?: ProviderSettings; message?: string };
      if (!response.ok || !data.settings) throw new Error(data.message || "Não foi possível atualizar.");
      setSaved(data.settings); setId(data.settings.id); setTrack(data.settings.trackInviteClick);
      toast.success("Configuração atualizada");
      return true;
    } catch (error) { toast.error(error instanceof Error ? error.message : "Falha na operação."); return false; }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await request({ action: "save", id, expectedId: saved.id, trackInviteClick: track })) setEditing(false);
  }
  const testUrl = "/marketing-teste/" + provider;
  return <div className="space-y-4">
    <section className="space-y-5 rounded-app-xl border border-app-line bg-app-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <MarketingProviderLogo provider={provider} />
        <div className="min-w-0 flex-1"><h2 className="font-heading text-xl font-semibold">{info.name}</h2><p className="text-sm text-app-ink-muted">{info.subtitle}</p></div>
        <Button variant="outline" onClick={() => setHelp(true)}>Como configurar?</Button>
      </div>
      {editing ? <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-app-ink-muted">Informe somente o identificador. Se mudar o ID, a integração será desativada até uma nova validação.</p>
        <label className="block space-y-1 text-sm font-medium"><span>{info.label}</span><ControlInput required value={id} pattern={info.pattern} maxLength={25} onChange={e => setId(e.target.value)} disabled={busy} placeholder={info.placeholder} className="block w-full rounded-lg border border-app-line bg-app-surface p-3" /></label>
        <label className="flex items-center gap-2 text-sm"><ControlInput type="checkbox" checked={track} disabled={busy} onChange={e => setTrack(e.target.checked)} /> Medir clique em criar convite</label>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar configuração"}</Button>{saved.id && <Button type="button" variant="outline" onClick={() => { setId(saved.id); setTrack(saved.trackInviteClick); setEditing(false); }} disabled={busy}>Cancelar</Button>}</div>
      </form> : <>
        <div className="rounded-xl border border-app-line bg-app-surface-muted p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">Configurado</p><span className="text-sm font-medium">{saved.enabled ? "Ativo" : saved.verifiedAt ? "Desativado" : "Aguardando validação"}</span></div>
          <p className="mt-2 break-all text-sm">{saved.id}</p>
          <p className="mt-1 text-xs text-app-ink-muted">{saved.verifiedAt ? "Recebimento confirmado manualmente em " + new Date(saved.verifiedAt).toLocaleString("pt-BR") : "O ID foi salvo, mas o recebimento ainda não foi confirmado."}</p>
          <p className="mt-1 text-xs text-app-ink-muted">Evento de clique: {saved.trackInviteClick ? "habilitado" : "desabilitado"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {saved.verifiedAt && <Button disabled={busy} variant={saved.enabled ? "outline" : "default"} onClick={() => void request({ action: "toggle", id: saved.id, enabled: !saved.enabled })}>{saved.enabled ? "Desativar" : "Ativar"}</Button>}
          <Button variant={saved.verifiedAt ? "outline" : "default"} disabled={busy} onClick={async () => { if (await request({ action: "prepare", id: saved.id })) { setConfirmed(false); setTestOpen(true); } }}>Preparar teste</Button>
          <Button variant="ghost" disabled={busy} onClick={() => setEditing(true)}>Editar configuração</Button>
        </div>
      </>}
    </section>
    <Dialog open={help} onOpenChange={setHelp}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Como configurar {info.name}</DialogTitle><DialogDescription>Siga os passos e valide a integração antes de ativar.</DialogDescription></DialogHeader><ol className="list-decimal space-y-3 pl-5 text-sm">{info.steps.map(step => <li key={step}>{step}</li>)}</ol><div className="flex flex-wrap gap-3"><a href={info.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-app-brand-ink underline">Abrir plataforma</a><a href={info.documentation} target="_blank" rel="noopener noreferrer" className="font-semibold text-app-brand-ink underline">Documentação oficial</a></div><Button variant="outline" onClick={() => setHelp(false)}>Fechar</Button></DialogContent></Dialog>
    <Dialog open={testOpen} onOpenChange={setTestOpen}><DialogContent><DialogHeader><DialogTitle>Validar {info.name}</DialogTitle><DialogDescription>O teste dura 30 minutos. O recebimento precisa ser conferido na plataforma externa; não é uma verificação automática.</DialogDescription></DialogHeader><p className="text-sm">Abra a página isolada de teste em uma nova aba. Envie o evento e confirme se o identificador e evento aparecem no diagnóstico.</p><div className="flex flex-wrap gap-3"><a href={testUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-app-brand-ink underline">Abrir página de teste</a><a href={info.diagnostic} target="_blank" rel="noopener noreferrer" className="font-semibold text-app-brand-ink underline">Abrir diagnóstico</a></div><code className="break-all rounded bg-app-surface-muted p-2 text-xs">{typeof window !== "undefined" ? window.location.origin + testUrl : testUrl}</code><label className="flex items-start gap-2 text-sm"><ControlInput type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /><span>Conferi o recebimento do evento no diagnóstico da plataforma e confirmo este ID.</span></label><Button disabled={busy || !confirmed} onClick={async () => { if (await request({ action: "verify", id: saved.id, confirmed: true })) setTestOpen(false); }}>Confirmar validação</Button></DialogContent></Dialog>
    <p className="text-xs text-app-ink-muted">A ativação permite o rastreamento somente na página inicial e após consentimento de publicidade. Não publica campanhas nem contrata anúncios.</p>
  </div>;
}
