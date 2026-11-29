
import Link from "next/link";
import type { Types } from "mongoose";
import { SupportForm } from "@/components/support/support-form";
import SupportTicketDB from "@/models/SupportTicketDB";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

export const supportLabels = { open: "Aberto", answered: "Respondido", resolved: "Resolvido" } as const;

export async function SupportCenter({ role, requesterId, organizationId = null, before }: {
  role: "guest" | "organizer"; requesterId: string | Types.ObjectId; organizationId?: Types.ObjectId | null; before?: string;
}) {
  const rows = await SupportTicketDB.find({ requesterRole: role, requesterId, organizationId, ...(before ? { _id: { $lt: before } } : {}) })
    .sort({ _id: -1 }).limit(26).lean();
  const page = rows.slice(0, 25);
  const href = role === "guest" ? "/convidado/ajuda" : "/organizador/ajuda";
  return <section className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
    <h1 className="font-heading text-3xl font-semibold">Ajuda e atendimento</h1>
    <Link href={role === "guest" ? "/ajuda?categoria=convidados" : "/ajuda?categoria=organizadores"} className="text-sm underline underline-offset-4">Consultar a Central de Ajuda</Link>
    <details className="rounded-app-lg border border-app-line bg-app-surface p-4">
      <summary className="cursor-pointer font-medium">Falar com o suporte</summary>
      <div className="mt-4"><SupportForm role={role} /></div>
    </details>
    <h2 className="font-heading text-xl font-semibold">Meus chamados</h2>
    {!page.length && <p className="text-sm text-app-ink-muted">Nenhum chamado nesta página.</p>}
    {page.map((ticket) => <article key={String(ticket._id)} className="space-y-2 rounded-app-lg border border-app-line bg-app-surface p-4">
      <h3 className="font-semibold">{ticket.subject}</h3>
      <p className="text-xs text-app-ink-muted">{supportLabels[ticket.status]} · {formatDateTimeInTimeZone(ticket.createdAt)}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{ticket.message}</p>
      {ticket.answer && <div className="border-t border-app-line pt-2 text-sm">
        <h4 className="font-semibold">Resposta do suporte</h4>
        <p className="mt-1 whitespace-pre-wrap break-words">{ticket.answer}</p>
      </div>}
    </article>)}
    <nav className="flex gap-4 text-sm" aria-label="Paginação dos chamados">
      {before && <Link href={href} className="underline">Primeira página</Link>}
      {rows.length > 25 && <Link href={`${href}?antes=${page[24]._id}`} className="underline">Chamados anteriores</Link>}
    </nav>
  </section>;
}
