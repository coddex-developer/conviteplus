"use client";
import { ControlSelect, ControlTextarea } from "@/components/ui/controls";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Ban, LifeBuoy } from "lucide-react";
import { GuestAuthShell } from "@/components/guest/guest-auth-shell";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

type Role = "guest" | "organizer";
type Ticket = { id: string; subject: string; status: string; message: string; updatedAt: string; answer?: string; messages: { role: string; text: string; at: string }[] };
const labels: Record<string, string> = { open: "Aberto", answered: "Respondido", resolved: "Resolvido" };

export function SuspendedAccountSupport({ initialRole }: { initialRole: Role }) {
  const [role, setRole] = useState(initialRole);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<"open" | "consult">("open");
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [sentId, setSentId] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setNotice(""); setError("");
    try {
      const response = await fetch("/api/conta/suspensa", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, email, action: requested ? mode : "request",
          ...(requested ? { code, ...(mode === "open" ? { message } : {}) } : {}) }) });
      const data = await response.json() as { message?: string; tickets?: Ticket[]; id?: string };
      if (!response.ok) throw new Error(data.message || "Não foi possível concluir.");
      setNotice(data.message || "Consulta concluída.");
      if (!requested) setRequested(true);
      else {
        setRequested(false); setCode("");
        if (data.tickets) setTickets(data.tickets);
        if (data.id) { setSentId(data.id); setMessage(""); setMode("consult"); }
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Tente novamente."); }
    finally { setBusy(false); }
  }
  return <GuestAuthShell organizer={role === "organizer"}>
    <div className="space-y-3">
      <span className="grid size-12 place-items-center rounded-app-xl bg-app-danger-soft text-app-danger-ink"><Ban className="size-6" aria-hidden="true" /></span>
      <h1 className="font-heading text-2xl font-semibold">Acesso suspenso</h1>
      <p className="text-sm leading-6 text-app-ink-muted">Se sua conta foi suspensa, você não poderá acessar o painel até uma revisão administrativa. Seus dados continuam preservados.</p>
      <p className="text-sm font-medium">Você pode solicitar uma revisão ou consultar a resposta do suporte por e-mail verificado.</p>
    </div>
    <form className="mt-6 space-y-4" onSubmit={submit}>
      <Field label="Tipo de conta" htmlFor="suspension-role"><ControlSelect id="suspension-role" value={role} disabled={requested || busy} onChange={e => { setRole(e.target.value === "organizer" ? "organizer" : "guest"); setTickets(null); setSentId(""); }} className="h-10 w-full rounded-app-lg border border-app-line bg-app-surface px-3"><option value="guest">Convidado</option><option value="organizer">Organizador</option></ControlSelect></Field>
      <Field label="E-mail da conta" htmlFor="suspension-email" required><Input id="suspension-email" type="email" value={email} onChange={e => { setEmail(e.target.value); setTickets(null); setSentId(""); }} disabled={requested || busy} required maxLength={254} /></Field>
      <Field label="Atendimento" htmlFor="suspension-mode"><ControlSelect id="suspension-mode" value={mode} disabled={busy} onChange={e => setMode(e.target.value === "consult" ? "consult" : "open")} className="h-10 w-full rounded-app-lg border border-app-line bg-app-surface px-3"><option value="open">Abrir chamado de revisão</option><option value="consult">Consultar meus chamados</option></ControlSelect></Field>
      {requested && <Field label="Código de atendimento" htmlFor="suspension-code" required><Input id="suspension-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0,6))} required pattern="[0-9]{6}" maxLength={6} /></Field>}
      {requested && mode === "open" && <Field label="Explique por que solicita a revisão" htmlFor="suspension-message" required><ControlTextarea id="suspension-message" rows={4} value={message} onChange={e => setMessage(e.target.value)} minLength={10} maxLength={3000} required className="w-full rounded-app-lg border border-app-line bg-app-surface p-3 text-sm" /></Field>}
      {notice && <p role="status" className="rounded-lg bg-app-brand-soft p-3 text-sm text-app-brand-ink">{notice}</p>}
      {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy || (requested && code.length !== 6)}><LifeBuoy className="size-4" />{busy ? "Processando…" : !requested ? "Receber código de atendimento" : mode === "open" ? "Abrir chamado" : "Consultar chamados"}</Button>
      {requested && <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => { setRequested(false); setCode(""); setNotice(""); }}>Solicitar outro código ou alterar e-mail</Button>}
    </form>
    {sentId && <p className="mt-4 break-all text-xs text-app-ink-muted">Protocolo: {sentId}</p>}
    {tickets && <section className="mt-6 space-y-3"><h2 className="font-heading font-semibold">Seus chamados</h2>{!tickets.length && <p className="text-sm">Nenhum chamado encontrado.</p>}{tickets.map(ticket => <article key={ticket.id} className="space-y-2 rounded-app-lg border border-app-line p-3 text-sm">
      <h3 className="font-semibold">{ticket.subject}</h3><p>{labels[ticket.status] || ticket.status} · {new Date(ticket.updatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      <p className="whitespace-pre-wrap break-words">{ticket.message}</p>
      {ticket.answer && <p className="whitespace-pre-wrap break-words"><strong>Suporte: </strong>{ticket.answer}</p>}
      {ticket.messages.map((row, i) => <p key={i} className="whitespace-pre-wrap break-words"><strong>{row.role === "admin" ? "Suporte: " : "Você: "}</strong>{row.text}</p>)}
    </article>)}</section>}
    <Link className="mt-6 block text-center text-sm font-medium text-app-brand-ink underline" href={role === "organizer" ? "/entrar" : "/convidado/entrar"}>Voltar ao login</Link>
  </GuestAuthShell>;
}
