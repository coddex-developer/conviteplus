
"use client";
import {useConfirmAction} from "@/components/ui/use-confirm-action";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function IndividualInvitationControls({ eventId, guestId }: { eventId: string; guestId: string }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);

  async function update(method: "POST" | "DELETE", data?: FormData) {
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/convites`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data ? { guestId, email: data.get("email"), days: Number(data.get("days")) } : { guestId }),
      });
      const result = await response.json() as { path?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível atualizar o convite.");
      setLink(result.path ? new URL(result.path, window.location.origin).href : "");
      toast.success(result.path ? "Link emitido" : "Link revogado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o convite.");
    } finally {
      setPending(false);
    }
  }

  function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void update("POST", new FormData(event.currentTarget));
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-app-brand-ink">Convite individual</summary>
      <form onSubmit={issue} className="mt-3 grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field htmlFor={`email-${guestId}`} label="E-mail do convidado" required>
          <Input id={`email-${guestId}`} name="email" type="email" required maxLength={254} />
        </Field>
        <Field htmlFor={`days-${guestId}`} label="Validade em dias" required>
          <Input id={`days-${guestId}`} name="days" type="number" min={1} max={90} defaultValue={30} required />
        </Field>
        <p className="text-app-ink-muted sm:col-span-2">Enviar um novo link invalida o anterior. Compartilhe o link apenas com o destinatário.</p>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending}>{pending ? "Aguarde…" : "Gerar link"}</Button>
          <Button type="button" size="sm" variant="outline" disabled={pending}
            onClick={async () => { if (await confirmAction("Revogar o link atual deste convidado?",{title:"Revogar convite?",confirmLabel:"Revogar link"})) void update("DELETE"); }}>
            Revogar link
          </Button>
        </div>
      </form>
      {link && <div className="mt-3">
        <Field htmlFor={`link-${guestId}`} label="Link individual para compartilhar">
          <Input id={`link-${guestId}`} value={link} readOnly onFocus={(event) => event.currentTarget.select()} />
        </Field>
        <Button type="button" size="sm" variant="outline" className="mt-2"
          onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success("Link copiado"), () => toast.error("Selecione e copie o endereço no campo acima."))}>Copiar link</Button>
      </div>}
      {confirmationDialog}
    </details>
  );
}
