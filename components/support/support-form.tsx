
"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

type Props = { role: "organizer" | "guest" } | {
  ticket: { id: string; answer: string; status: string };
};

export function SupportForm(props: Props) {
  const router = useRouter();
  const id = useId();
  const [pending, setPending] = useState(false);
  const ticket = "ticket" in props ? props.ticket : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const isReply = "ticket" in props;
    setPending(true);
    try {
      const result = await fetch(isReply ? `/api/admin/suporte/${props.ticket.id}` : "/api/atendimento", {
        method: isReply ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isReply ? data : { ...data, role: props.role }),
      });
      if (!result.ok) throw new Error((await result.json()).message);
      if (!isReply) form.reset();
      toast.success(isReply ? "Resposta salva" : "Chamado aberto");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-3">
    {ticket ? <Field label="Resposta ao solicitante" htmlFor={id + "-answer"} required>
      <Textarea id={id + "-answer"} name="answer" defaultValue={ticket.answer} required minLength={3} maxLength={4000} />
    </Field> : <>
      <Field label="Assunto" htmlFor={id + "-subject"} required><Input id={id + "-subject"} name="subject" minLength={3} maxLength={120} required /></Field>
      <Field label="Mensagem" htmlFor={id + "-message"} required hint="Evite incluir senhas ou dados de pagamento.">
        <Textarea id={id + "-message"} name="message" minLength={10} maxLength={3000} required />
      </Field>
    </>}
    {ticket && <Field label="Situação" htmlFor={id + "-status"}>
      <Select id={id + "-status"} name="status" defaultValue={ticket.status === "resolved" ? "resolved" : "answered"}>
        <option value="answered">Respondido</option><option value="resolved">Resolvido</option>
      </Select>
    </Field>}
    <Button type="submit" disabled={pending}>{pending ? "Enviando…" : ticket ? "Salvar resposta" : "Abrir chamado"}</Button>
  </form>;
}
