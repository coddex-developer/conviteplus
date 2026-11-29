
import Link from "next/link";
import { redirect } from "next/navigation";
import { SupportForm } from "@/components/support/support-form";
import { supportLabels } from "@/components/support/support-center";
import { hasValidAdminSession } from "@/lib/admin-auth";
import SupportTicketDB from "@/models/SupportTicketDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; situacao?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, situacao } = await searchParams;
  const status = situacao === "open" || situacao === "answered" || situacao === "resolved" ? situacao : "";
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const tickets = await SupportTicketDB.find({ ...(status ? { status } : {}), ...(before ? { _id: { $lt: before } } : {}) })
    .sort({ _id: -1 }).limit(26).lean();
  return <section className="premium-page space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Atendimento" title="Chamados de suporte" description="Acompanhe solicitações e responda organizadores e convidados." />
    <nav aria-label="Situação dos chamados" className="flex w-fit flex-wrap rounded-full border border-app-line bg-app-surface p-1">
      <Link className={`min-h-9 rounded-full px-4 py-2 text-sm font-semibold ${!status ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`} aria-current={!status ? "page" : undefined} href="/admin/suporte">Todos</Link>
      {Object.entries(supportLabels).map(([key, label]) => <Link key={key} className={`min-h-9 rounded-full px-4 py-2 text-sm font-semibold ${status === key ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`} aria-current={status === key ? "page" : undefined} href={`/admin/suporte?situacao=${key}`}>{label}</Link>)}
    </nav>
    {tickets.length === 0 && <p className="text-sm text-app-ink-muted">Nenhum chamado encontrado.</p>}
    {tickets.slice(0, 25).map((ticket) => <details key={String(ticket._id)} className="space-y-3 rounded-app-lg border border-app-line bg-app-surface p-4">
      <summary className="cursor-pointer font-semibold">{ticket.subject} · {supportLabels[ticket.status]}</summary>
      <p className="text-xs text-app-ink-muted">{ticket.requesterRole === "guest" ? "Convidado" : "Organizador"} · {String(ticket.requesterId)}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{ticket.message}</p>
      <SupportForm ticket={{ id: String(ticket._id), answer: ticket.answer ?? "", status: ticket.status }} />
    </details>)}
    {tickets.length > 25 && <Link className="text-sm underline" href={`/admin/suporte?situacao=${status}&antes=${tickets[24]._id}`}>Chamados anteriores</Link>}
  </section>;
}
