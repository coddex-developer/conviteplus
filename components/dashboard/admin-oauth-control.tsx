"use client";
import { AppSurface } from "@/components/ui/app-surfaces";

import Link from "next/link";
import { LogIn, Power } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";

type Revision = { id: string; clientId: string; tested: boolean; revoked: boolean; selected: boolean; origin: string };

type LegacyConfiguration = { clientId: string; origin: string; selected: boolean };

export function AdminOAuthControl({ revisions, enabled, origin, legacy = null, encryptionReady = true }: { revisions: Revision[]; enabled: boolean; origin: string; legacy?: LegacyConfiguration | null; encryptionReady?: boolean }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();
  const busy = saving || refreshing;
  async function send(method: "POST" | "PATCH", value: object) {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/oauth", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      toast.success(method === "POST" ? "Revisão criada. Teste antes de ativar." : "Configuração atualizada");
      startTransition(() => router.refresh());
      return true;
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setSaving(false); }
    return false;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await send("POST", { clientId: data.get("clientId"), secret: data.get("secret") })) { form.reset(); setCreateOpen(false); }
  }

  return (
    <div className="space-y-4">
      <AppSurface as="section" aria-labelledby="google-login-title" className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink">
            <LogIn aria-hidden="true" className="size-5" />
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="google-login-title" className="font-heading text-lg font-semibold">Login com Google</h2>
              <Badge tone={enabled ? "success" : "neutral"}>{enabled ? "Ativo" : "Desativado"}</Badge>
            </div>
            <p className="text-sm text-app-ink-muted">
              Quando ativo, o botão Continuar com Google aparece nos formulários de organizadores e convidados.
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="lg"
          variant={enabled ? "outline" : "default"}
          disabled={busy}
          onClick={() => void send("PATCH", { action: enabled ? "disable" : "enable" })}
        >
          <Power aria-hidden="true" />
          {enabled ? "Desativar Google" : "Ativar Google"}
        </Button>
      </AppSurface>
      {!encryptionReady && <p role="status" className="rounded-app-md border border-app-line p-4 text-sm text-app-ink-muted">A chave de criptografia independente do servidor precisa ser configurada para iniciar o login com Google. As credenciais existentes no banco não precisam ser cadastradas novamente. Não altere uma chave que já protege dados sem uma migração segura.</p>}
      {legacy && <AppSurface as="section" className="space-y-2 p-5">
        <div className="flex flex-wrap items-center gap-2"><h2 className="font-heading text-base font-semibold">Configuração existente</h2><Badge tone={legacy.selected && enabled ? "success" : "neutral"}>{legacy.selected ? (enabled ? "Em uso" : "Selecionada") : "Histórica"}</Badge></div>
        <p className="break-all text-sm">{legacy.clientId}</p>
        <p className="text-sm text-app-ink-muted">Client Secret armazenado de forma criptografada no banco. Não é necessário informá-lo novamente.</p>
        <p className="text-sm text-app-ink-muted">URI autorizada no Google Cloud <code className="mt-1 block break-all">{legacy.origin ? legacy.origin.replace(/\/+$/, "") + "/api/guest/auth/google/callback" : "URL pública não configurada"}</code></p>
      </AppSurface>}
      <Button type="button" onClick={() => setCreateOpen(true)} disabled={busy || !encryptionReady}>Nova revisão</Button>
      <Dialog open={createOpen} onOpenChange={next => { if (!busy) setCreateOpen(next); }}>
        <DialogContent showCloseButton={!busy}>
          <DialogHeader><DialogTitle>Nova revisão</DialogTitle><DialogDescription>Cadastre as credenciais do Google para testar antes da ativação.</DialogDescription></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
        <Field label="Client ID" htmlFor="clientId" required><Input id="clientId" name="clientId" required maxLength={300} /></Field>
        <Field label="Client Secret" htmlFor="secret" required><Input id="secret" name="secret" type="password" autoComplete="new-password" required maxLength={500} /></Field>
        <p className="break-all text-sm text-app-ink-muted">URI autorizada no Google Cloud<br />{origin}/api/guest/auth/google/callback</p>
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setCreateOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy}>Guardar rascunho</Button></div>
          </form>
        </DialogContent>
      </Dialog>
      {revisions.map((revision) => (
        <article className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-5" key={revision.id}>
          <h2 className="break-all text-sm font-semibold">{revision.clientId}</h2>
          <p className="break-all text-sm text-app-ink-muted">{revision.revoked ? "Revogada" : revision.selected ? (enabled ? "Em uso" : "Selecionada") : revision.tested ? "Testada" : "Aguardando teste"}</p>
          <p className="text-sm text-app-ink-muted">
            URI autorizada no Google Cloud
            <code className="mt-1 block break-all">{revision.origin}/api/guest/auth/google/callback</code>
          </p>
          {!revision.revoked && <div className="flex flex-wrap gap-2">
            <Link href={`/api/guest/auth/google?mode=test&revision=${revision.id}`} prefetch={false} className={buttonVariants({ variant: "outline" })}>Testar com Google</Link>
            {revision.tested && !revision.selected && <Button type="button" disabled={busy} onClick={() => void send("PATCH", { action: "activate", id: revision.id })}>Ativar revisão</Button>}
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setRevokeId(revision.id)}>Revogar</Button>
          </div>}
        </article>
      ))}
      <Dialog open={revokeId !== null} onOpenChange={next => { if (!next && !busy) setRevokeId(null); }}><DialogContent showCloseButton={!busy}><DialogHeader><DialogTitle>Revogar credencial?</DialogTitle><DialogDescription>Isso pode interromper retornos de autenticação que ainda usam esta credencial.</DialogDescription></DialogHeader><div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setRevokeId(null)}>Cancelar</Button><Button type="button" variant="destructive" disabled={busy} onClick={async () => { if (revokeId && await send("PATCH", { action: "revoke", id: revokeId })) setRevokeId(null); }}>Confirmar revogação</Button></div></DialogContent></Dialog>
    </div>
  );
}
