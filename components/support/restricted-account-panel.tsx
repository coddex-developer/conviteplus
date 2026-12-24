"use client";
import { useState, type FormEvent } from "react";
import { Ban, LifeBuoy, LogOut, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ControlSelect, ControlTextarea } from "@/components/ui/controls";

type Role = "guest" | "organizer";
type Ticket = { id: string; subject: string; status: string; message: string; answer?: string; messages: { role: string; text: string; at: string }[] };
const labels: Record<string, string> = { open: "Aberto", answered: "Respondido", resolved: "Resolvido" };
const subjects = ["Revisão de suspensão de conta", "Relatar problema", "Fazer pergunta"];

export function RestrictedAccountPanel({ role, name }: { role: Role; name: string }) {
  const [view, setView] = useState<"card" | "open" | "consult">("card");
  const [subject, setSubject] = useState(subjects[0]);
  const [message, setMessage] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const login = role === "organizer" ? "/entrar" : "/convidado/entrar";

  async function action(kind: "session_open" | "session_consult" | "session_logout") {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/conta/suspensa", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, action: kind, ...(kind === "session_open" ? { subject, message } : {}) }),
      });
      const result = await response.json() as { message?: string; id?: string; tickets?: Ticket[] };
      if (response.status === 401) { window.location.replace(login); return; }
      if (!response.ok) throw new Error(result.message || "Não foi possível concluir.");
      if (kind === "session_logout") { window.location.replace(login); return; }
      if (kind === "session_open") {
        setMessage(""); setView("card"); setNotice((result.message || "Chamado aberto.") + (result.id ? " Protocolo: " + result.id : ""));
      } else { setTickets(result.tickets ?? []); setView("consult"); }
    } catch (err) { setError(err instanceof Error ? err.message : "Tente novamente."); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void action("session_open"); }

  return <main className="min-h-dvh bg-app-canvas px-4 py-8 text-app-ink">
    <header className="mx-auto flex max-w-3xl items-center justify-between gap-3 border-b border-app-line pb-4">
      <div><p className="font-heading text-lg font-semibold">ConvitePlus</p><p className="text-xs text-app-ink-muted">{role === "organizer" ? "Área do organizador" : "Área do convidado"}</p></div>
      <Button variant="ghost" disabled={busy} onClick={() => void action("session_logout")}><LogOut className="size-4" />Sair</Button>
    </header>
    <section className="mx-auto mt-12 max-w-lg space-y-5 rounded-app-xl border border-app-line bg-app-surface p-5 sm:p-8" aria-labelledby="restricted-title">
      <div className="grid size-12 place-items-center rounded-app-xl bg-app-danger-soft text-app-danger-ink"><Ban className="size-6" aria-hidden="true" /></div>
      <div className="space-y-2"><h1 id="restricted-title" className="font-heading text-2xl font-semibold">Acesso suspenso</h1>
      {name && <p className="text-sm font-medium">{name}</p>}
      <p className="text-sm leading-6 text-app-ink-muted">As funcionalidades da sua conta estão bloqueadas. Seus dados estão preservados. Somente a administração poderá liberar seu acesso.</p></div>
      {view === "card" && <div className="grid gap-3">
        <Button disabled={busy} onClick={() => { setView("open"); setError(""); setNotice(""); }}><LifeBuoy className="size-4" />Falar com o suporte</Button>
        <Button variant="outline" disabled={busy} onClick={() => void action("session_consult")}><MessageSquare className="size-4" />Acompanhar atendimento</Button>
      </div>}
      {view === "open" && <form onSubmit={submit} className="space-y-4">
        <Field label="Assunto" htmlFor="restricted-subject"><ControlSelect id="restricted-subject" value={subject} onChange={event => setSubject(event.target.value)} disabled={busy} className="h-10 w-full rounded-app-lg border border-app-line bg-app-surface px-3">{subjects.map(item => <option key={item}>{item}</option>)}</ControlSelect></Field>
        <Field label="Mensagem" htmlFor="restricted-message" required><ControlTextarea id="restricted-message" rows={5} value={message} onChange={event => setMessage(event.target.value)} required minLength={10} maxLength={3000} disabled={busy} className="w-full rounded-app-lg border border-app-line bg-app-surface p-3 text-sm" /></Field>
        <Button className="w-full" type="submit" disabled={busy || message.trim().length < 10}>{busy ? "Enviando…" : "Enviar ao suporte"}</Button>
        <Button className="w-full" type="button" variant="ghost" disabled={busy} onClick={() => setView("card")}>Voltar</Button>
      </form>}
      {view === "consult" && <div className="space-y-3">
        <h2 className="font-heading font-semibold">Seus chamados</h2>
        {!tickets.length && <p className="text-sm text-app-ink-muted">Nenhum chamado encontrado.</p>}
        {tickets.map(ticket => <article key={ticket.id} className="space-y-2 rounded-app-lg border border-app-line p-3 text-sm">
          <h3 className="font-semibold">{ticket.subject}</h3><p className="text-app-ink-muted">{labels[ticket.status] || ticket.status}</p>
          <p className="whitespace-pre-wrap break-words">{ticket.message}</p>
          {ticket.answer && <p className="whitespace-pre-wrap break-words"><strong>Suporte: </strong>{ticket.answer}</p>}
          {ticket.messages.map((row, index) => <p key={index} className="whitespace-pre-wrap break-words"><strong>{row.role === "admin" ? "Suporte: " : "Você: "}</strong>{row.text}</p>)}
        </article>)}
        <Button className="w-full" variant="outline" disabled={busy} onClick={() => void action("session_consult")}>Atualizar chamados</Button>
        <Button className="w-full" variant="ghost" disabled={busy} onClick={() => setView("card")}>Voltar</Button>
      </div>}
      {notice && <p role="status" className="break-words rounded-app-lg bg-app-brand-soft p-3 text-sm text-app-brand-ink">{notice}</p>}
      {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
    </section>
  </main>;
}
