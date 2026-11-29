"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

type Revision = { id: string; clientId: string; tested: boolean; revoked: boolean; active: boolean; origin: string };

export function AdminOAuthControl({ revisions, enabled, origin }: { revisions: Revision[]; enabled: boolean; origin: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const testedRevision = revisions.find((revision) => revision.tested && !revision.revoked && !revision.active);
  async function send(method: "POST" | "PATCH", value: object) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/oauth", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      toast.success(method === "POST" ? "Revisão criada. Teste antes de ativar." : "Configuração atualizada");
      router.refresh();
      return true;
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
    return false;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await send("POST", { clientId: data.get("clientId"), secret: data.get("secret") })) form.reset();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <h2 className="font-heading text-xl font-semibold">Nova revisão</h2>
        <Field label="Client ID" htmlFor="clientId" required><Input id="clientId" name="clientId" required maxLength={300} /></Field>
        <Field label="Client Secret" htmlFor="secret" required><Input id="secret" name="secret" type="password" autoComplete="new-password" required maxLength={500} /></Field>
        <p className="break-all text-sm text-app-ink-muted">URI autorizada no Google Cloud<br />{origin}/api/guest/auth/google/callback</p>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Guardar rascunho</Button>
          {enabled ? (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void send("PATCH", { action: "disable" })}>Desativar Google</Button>
          ) : testedRevision ? (
            <Button type="button" variant="default" disabled={busy} onClick={() => void send("PATCH", { action: "activate", id: testedRevision.id })}>Ativar Google</Button>
          ) : (
            <p className="self-center text-sm text-app-ink-muted">Teste uma revisão antes de ativar o Google.</p>
          )}
        </div>
      </form>
      {revisions.map((revision) => (
        <article className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-5" key={revision.id}>
          <h2 className="break-all text-sm font-semibold">{revision.clientId}</h2>
          <p className="break-all text-sm text-app-ink-muted">{revision.revoked ? "Revogada" : revision.active ? "Ativa" : revision.tested ? "Testada" : "Aguardando teste"} · {revision.origin}</p>
          {!revision.revoked && <div className="flex flex-wrap gap-2">
            <Link href={`/api/guest/auth/google?mode=test&revision=${revision.id}`} prefetch={false} className={buttonVariants({ variant: "outline" })}>Testar com Google</Link>
            {revision.tested && !revision.active && <Button type="button" disabled={busy} onClick={() => void send("PATCH", { action: "activate", id: revision.id })}>Ativar revisão</Button>}
            <Button type="button" variant="ghost" disabled={busy} onClick={() => {
              if (window.confirm("Revogar esta credencial e interromper os retornos que ainda a usam?")) void send("PATCH", { action: "revoke", id: revision.id });
            }}>Revogar</Button>
          </div>}
        </article>
      ))}
    </div>
  );
}
