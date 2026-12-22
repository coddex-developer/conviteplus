
"use client";
import { invitationMessage } from "@/lib/invitation-share";
import { copyTextToClipboard } from "@/lib/clipboard";
import {useConfirmAction} from "@/components/ui/use-confirm-action";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { organizerWhatsAppUrl } from "@/lib/phone";
import { Field, Input } from "@/components/ui/field";

export function IndividualInvitationControls({ eventId, guestId, linked = false, phone = "" }: { eventId: string; guestId: string; linked?: boolean; phone?: string }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const fieldId = useId();
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  const [email,setEmail]=useState("");
  const [expiresAt,setExpiresAt]=useState("");

  async function update(method: "POST" | "DELETE", data?: FormData) {
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/convites`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data ? { guestId, email: String(data.get("email") ?? "").trim() || null, days: Number(data.get("days")) } : { guestId }),
      });
      const result = await response.json() as { path?: string; message?: string; expiresAt?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível atualizar o convite.");
      setLink(result.path ? new URL(result.path, window.location.origin).href : "");
      setExpiresAt(result.expiresAt ?? "");
      toast.success(result.path ? "Link emitido" : "Link revogado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o convite.");
    } finally {
      setPending(false);
    }
  }

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!email.trim() && !await confirmAction("Sem e-mail definido, a primeira conta verificada que usar este link poderá assumir o cadastro. Envie somente ao destinatário, nunca em grupos.",{title:"Gerar link privado?",confirmLabel:"Gerar link"})) return;
    await update("POST", data);
  }
  const whatsapp = link && organizerWhatsAppUrl(phone, "Olá! Este é seu convite individual. Use este link para acessar e confirmar sua presença: " + link);

  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-app-brand-ink">Convite individual</summary>
      <form onSubmit={issue} className="mt-3 grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field htmlFor={`email-${fieldId}`} label={linked ? "E-mail verificado da conta" : "E-mail do convidado (opcional)"} required={linked}>
          <Input id={`email-${fieldId}`} name="email" type="email" required={linked} maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} />
        </Field>
        <Field htmlFor={`days-${fieldId}`} label="Validade em dias" required>
          <Input id={`days-${fieldId}`} name="days" type="number" min={1} max={!email.trim() && !linked ? 7 : 90} key={!email.trim() && !linked ? "private" : "bound"} defaultValue={!email.trim() && !linked ? 7 : 30} required />
        </Field>
        <p className="text-app-ink-muted sm:col-span-2">{linked ? "Use o e-mail verificado da conta vinculada." : "Sem e-mail, o convidado informa o próprio endereço ao confirmar. O link é pessoal e vale até 7 dias."} Gerar outro link invalida o anterior.</p>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending}>{pending ? "Aguarde…" : "Gerar link"}</Button>
          <Button type="button" size="sm" variant="outline" disabled={pending}
            onClick={async () => { if (await confirmAction("Revogar o link atual deste convidado?",{title:"Revogar convite?",confirmLabel:"Revogar link"})) void update("DELETE"); }}>
            Revogar link
          </Button>
        </div>
      </form>
      {link && <div className="mt-3">
        <Field htmlFor={`link-${fieldId}`} label="Link individual para compartilhar">
          <Input id={`link-${fieldId}`} value={link} readOnly onFocus={(event) => event.currentTarget.select()} />
        </Field>
        <Button type="button" size="sm" variant="outline" className="mt-2"
          onClick={() => void copyTextToClipboard(invitationMessage(link)).then(copied => copied ? toast.success("Mensagem e link copiados") : toast.error("Selecione e copie o endereço no campo acima."))}>Copiar link</Button>
        {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex min-h-11 items-center font-medium text-app-brand-ink underline">Enviar pelo WhatsApp</a>}
        {expiresAt && <p className="mt-1 text-xs text-app-ink-muted">Válido até {new Date(expiresAt).toLocaleDateString("pt-BR")}. Compartilhe somente com o destinatário.</p>}
      </div>}
      {confirmationDialog}
    </details>
  );
}
