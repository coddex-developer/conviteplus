import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { ArrowLeft, Inbox, MessageCircle } from "lucide-react";
import { SupportAvatar } from "@/components/support/support-avatar";
import { SupportChat } from "@/components/support/support-chat";
import { SupportForm } from "@/components/support/support-form";
import { SupportInboxRefresh } from "@/components/support/support-inbox-refresh";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { SupportScope } from "@/lib/support-auth";
import { getSupportOrganizerProfiles, getSupportGuestProfiles } from "@/lib/support-organizer-profile";
import { supportId, supportLabels, supportPath, type SupportRole } from "@/lib/support-display";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import SupportTicketDB from "@/models/SupportTicketDB";

type Status = keyof typeof supportLabels;

export async function SupportCenter({ role, scope, before, selected, status }: {
  role: SupportRole;
  scope?: SupportScope;
  before?: string;
  selected?: string;
  status?: Status;
}) {
  if (role !== "admin" && (!scope || scope.requesterRole !== role)) return null;
  const isAdmin = role === "admin";
  const beforeId = typeof before === "string" && supportId.test(before) ? before : undefined;
  const filter = { ...scope, ...(status && { status }) };
  const cursor = beforeId ? await SupportTicketDB.findOne({ ...filter, _id: beforeId }).select("updatedAt").lean() : null;
  const rows = await SupportTicketDB.find({
    ...filter,
    ...(cursor && { $or: [{ updatedAt: { $lt: cursor.updatedAt } }, { updatedAt: cursor.updatedAt, _id: { $lt: cursor._id } }] }),
  }).sort({ updatedAt: -1, _id: -1 }).limit(26).lean();
  const tickets = rows.slice(0, 25);
  const profiles = await getSupportOrganizerProfiles(isAdmin
    ? tickets.filter((ticket) => ticket.requesterRole === "organizer").map((ticket) => ticket.requesterId)
    : []);
  const guestProfiles = await getSupportGuestProfiles(isAdmin ? tickets.filter(ticket=>ticket.requesterRole==="guest").map(ticket=>ticket.requesterId) : []);
  const activeId = typeof selected === "string" && supportId.test(selected) ? selected.toLowerCase() : undefined;

  function getHref(ticket?: string, previous?: string, filtered = status) {
    const query = new URLSearchParams();
    if (ticket) query.set("chamado", ticket);
    if (previous) query.set("antes", previous);
    if (filtered) query.set("situacao", filtered);
    return query.size ? `${supportPath(role)}?${query}` : supportPath(role);
  }

  return (
    <AppPage as="section" data-support-conversation={activeId ? "" : undefined}
      className={`${activeId ? "lg:space-y-5" : "space-y-4 sm:space-y-5"} ${role === "organizer" ? "" : "p-4 sm:p-7"}`}>
      <SupportInboxRefresh role={role} />
      <div className={activeId ? "hidden xl:block" : undefined}>
        <PageHeader
          title={isAdmin ? "Chamados de suporte" : "Ajuda e atendimento"}
          description={isAdmin ? "Acompanhe os chamados e converse com organizadores e convidados." : "Abra um chamado ou continue uma conversa com a equipe de suporte."}
          actions={role !== "admin" && <>
            <Link className={buttonVariants({ variant: "outline" })} href={role === "guest" ? "/ajuda?categoria=convidados" : "/ajuda?categoria=organizadores"}>
              Central de Ajuda
            </Link>
            <SupportForm role={role} />
          </>}
        />
      </div>

      {activeId && <Link className={buttonVariants({ variant: "ghost", className: "max-lg:m-2 max-lg:shrink-0 max-lg:self-start xl:hidden" })} href={getHref(undefined, beforeId)}>
        <ArrowLeft aria-hidden="true" /> Voltar aos chamados
      </Link>}

      <div data-support-conversation-body className="grid items-start gap-4 xl:grid-cols-[minmax(17rem,0.8fr)_minmax(0,1.7fr)]">
        <AppSurface as="aside" className={`min-w-0 overflow-hidden ${activeId ? "hidden xl:block" : ""}`} aria-label="Caixa de entrada">
          <div className="space-y-3 border-b border-app-line p-4">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
              <Inbox aria-hidden="true" className="size-4 text-app-brand-ink" />{isAdmin ? "Caixa de entrada" : "Meus chamados"}
            </h2>
            {isAdmin && <nav aria-label="Filtrar chamados" className="flex flex-wrap gap-1">
              <Link href={supportPath(role)} aria-current={!status ? "page" : undefined} className={buttonVariants({ size: "sm", variant: !status ? "secondary" : "ghost" })}>Todos</Link>
              {Object.entries(supportLabels).map(([value, label]) => (
                <Link key={value} href={getHref(undefined, undefined, value as Status)} aria-current={status === value ? "page" : undefined}
                  className={buttonVariants({ size: "sm", variant: status === value ? "secondary" : "ghost" })}>{label}</Link>
              ))}
            </nav>}
          </div>
          {tickets.length ? (
            <ul className="max-h-[min(64dvh,40rem)] divide-y divide-app-line overflow-y-auto">
              {tickets.map((ticket) => {
                const id = String(ticket._id);
                const unread = isAdmin ? ticket.adminUnread : ticket.requesterUnread;
                const profile = ticket.requesterRole === "organizer" ? profiles.get(String(ticket.requesterId)) : guestProfiles.get(String(ticket.requesterId));
                const name = profile?.name || ticket.requesterName || (ticket.requesterRole === "guest" ? "Convidado" : "Organizador");
                return <li key={id}>
                  <Link aria-current={activeId === id ? "page" : undefined} href={getHref(id, beforeId)}
                    className={`flex min-w-0 items-start gap-3 px-4 py-3.5 outline-none transition hover:bg-app-surface-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-app-ring ${activeId === id ? "bg-app-brand-soft/65" : ""}`}>
                    {isAdmin ? <SupportAvatar name={name} picture={profile?.picture} size={36} /> :
                      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-app-brand-soft text-app-brand-ink">
                        <MessageCircle className="size-4" />
                      </span>}
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block truncate text-sm font-semibold text-app-ink">{ticket.subject}</span>
                      {isAdmin && <span className="block truncate text-xs text-app-ink-muted">{name}</span>}
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-app-ink-muted">
                        <Badge tone={unread ? "brand" : "neutral"}>{unread ? "Nova mensagem" : supportLabels[ticket.status]}</Badge>
                        <time dateTime={ticket.updatedAt.toISOString()}>{formatDateTimeInTimeZone(ticket.updatedAt)}</time>
                      </span>
                    </span>
                  </Link>
                </li>;
              })}
            </ul>
          ) : <p className="p-4 text-sm text-app-ink-muted">Nenhum chamado nesta lista.</p>}
          {(beforeId || rows.length > 25) && <nav aria-label="Paginação dos chamados" className="flex flex-wrap gap-2 border-t border-app-line p-3">
            {beforeId && <Link href={getHref(activeId)} className={buttonVariants({ size: "sm", variant: "ghost" })}>Mais recentes</Link>}
            {rows.length > 25 && <Link href={getHref(activeId, String(tickets[24]._id))} className={buttonVariants({ size: "sm", variant: "outline" })}>Chamados anteriores</Link>}
          </nav>}
        </AppSurface>

        {activeId ? <SupportChat key={activeId} ticketId={activeId} role={role} /> :
          <EmptyState className="hidden min-h-96 xl:flex" icon={<MessageCircle aria-hidden="true" className="size-5" />}
            title="Selecione um chamado" description="O histórico e as mensagens aparecem aqui." />}
      </div>
    </AppPage>
  );
}
