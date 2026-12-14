"use client";
import { ControlButton } from "@/components/ui/controls";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, BookmarkPlus, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { InvitationDesign } from "@/lib/invitation-design";

export function EventReuseActions({ eventId, eventName, ticket, minDate, templateDesign, settings = false }: { eventId: string; eventName: string; ticket: boolean; minDate: string; templateDesign?: InvitationDesign; settings?: boolean }) {
  const router = useRouter(), [open, setOpen] = useState<"copy" | "template" | null>(null);
  const [name, setName] = useState(""), [date, setDate] = useState(""), [time, setTime] = useState("");
  const [nonce, setNonce] = useState(""), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const submitting = useRef(false);
  function start(kind: "copy" | "template") {
    setName(kind === "copy" ? `${eventName} — nova edição`.slice(0, 120) : eventName.slice(0, 100));
    setDate(""); setTime(""); setNonce(crypto.randomUUID()); setMessage(""); setOpen(kind);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !open) return;
    submitting.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch(open === "copy" ? `/api/organizador/eventos/${eventId}/duplicar` : "/api/organizador/modelos", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(open === "copy" ? { eventName: name, dateOfEvent: date, timeOfEvent: time, nonce } : { name, design: templateDesign }),
      });
      const result = await response.json() as { id?: string; message?: string };
      if (!response.ok || !result.id) throw new Error(result.message ?? "Não foi possível salvar. Tente novamente.");
      if (open === "copy") { router.push(`/organizador/eventos/${result.id}/${ticket ? "ingressos" : "editar"}`); return; }
      else { setOpen(null); setMessage("Modelo salvo. Você pode escolhê-lo no estúdio ao preparar outro convite."); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <div className="space-y-2">
    {settings ? <div className="grid gap-2"><ControlButton type="button" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => start("copy")} aria-label="Duplicar evento"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Copy aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Duplicar evento</span><span className="mt-0.5 block text-xs text-app-ink-muted">Crie um novo rascunho com os dados e o visual.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></ControlButton>{templateDesign && !ticket && <ControlButton type="button" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => start("template")} aria-label="Salvar visual como modelo"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><BookmarkPlus aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Salvar visual como modelo</span><span className="mt-0.5 block text-xs text-app-ink-muted">Reutilize o design em outros convites.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></ControlButton>}</div> : <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => start("copy")}><Copy aria-hidden="true" />Duplicar evento</Button>{templateDesign && !ticket && <Button type="button" variant="outline" onClick={() => start("template")}><BookmarkPlus aria-hidden="true" />Salvar visual como modelo</Button>}</div>}
    {!open && message && <p role="status" className="text-sm text-app-success-ink">{message}</p>}
    <Dialog open={Boolean(open)} onOpenChange={value => { if (!value && !busy) setOpen(null); }}>
      <DialogContent showCloseButton={!busy}>
        <DialogHeader><DialogTitle>{open === "copy" ? "Preparar uma nova edição" : "Salvar modelo de convite"}</DialogTitle><DialogDescription>{open === "copy" ? "Os detalhes e o visual serão copiados para um novo rascunho. Escolha o nome e a nova data." : "Salve o visual para reutilizá-lo no estúdio. Um modelo com o mesmo nome será atualizado."}</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field htmlFor="reuse-event-name" label={open === "copy" ? "Nome do novo evento" : "Nome do modelo"} required><Input id="reuse-event-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={open === "copy" ? 120 : 100} required disabled={busy} /></Field>
          {open === "copy" && <><div className="grid gap-4 sm:grid-cols-2"><Field htmlFor="reuse-date" label="Nova data" required><DatePicker id="reuse-date" label="Nova data do evento" value={date} onChange={setDate} min={minDate} required disabled={busy} /></Field><Field htmlFor="reuse-time" label="Horário" required><TimePicker id="reuse-time" value={time} onValueChange={setTime} required disabled={busy} /></Field></div><p className="text-sm leading-6 text-app-ink-muted">Convidados, presentes, pedidos, mensagens e cobranças ficam no evento original. A nova edição começa sem publicação{ticket ? ", sem lotes e sem configuração de venda; prepare esses itens antes de abrir inscrições" : " e precisa de revisão antes de usar seus benefícios de publicação"}.</p></>}
          {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
          <DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(null)}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Salvando…" : open === "copy" ? "Criar rascunho" : "Salvar modelo"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
