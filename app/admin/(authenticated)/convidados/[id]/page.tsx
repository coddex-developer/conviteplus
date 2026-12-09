import { adminListReturn } from "@/features/platform";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, CreditCard, Mail, Phone, ShieldCheck } from "lucide-react";
import { AdminAccountManager } from "@/components/dashboard/admin-account-manager";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";

const responseLabels: Record<string, string> = { pending: "Aguardando", confirmed: "Confirmado", maybe: "Talvez", declined: "Não participará" };
const requestLabels: Record<string, string> = { pending: "Pedido pendente", approved: "Pedido aprovado", rejected: "Pedido recusado" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ retorno?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { id } = await params;
  const returnTo = adminListReturn((await searchParams).retorno, "/admin/convidados");
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const guest = await GuestAccountDB.findById(id).select("name email phone emailVerified active createdAt googlePicture profilePicture profilePictureUpdatedAt").lean();
  if (!guest) notFound();
  const picture = await resolveProfilePicture("guest",guest);
  const [responses, requests] = await Promise.all([
    RSVPDB.find({ accountId: guest._id }).select("eventId status companionCount updatedAt").sort({ updatedAt: -1 }).lean(),
    ParticipationRequestDB.find({ accountId: guest._id }).select("eventId status updatedAt").sort({ updatedAt: -1 }).lean(),
  ]);
  const eventIds = [...new Set([...responses.map((row) => String(row.eventId)), ...requests.map((row) => String(row.eventId))])];
  const events = eventIds.length ? await EventDB.find({ _id: { $in: eventIds } }).select("eventName dateOfEvent timeOfEvent published archivedAt").lean() : [];
  const eventMap = new Map(events.map((event) => [String(event._id), event]));
  return <AppPage as="section" className="max-w-5xl space-y-6 p-4 sm:p-7">
    <Link href={returnTo} className="text-sm underline underline-offset-4">Voltar aos convidados</Link>
    <div className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs sm:p-6">
      <div className="flex items-start gap-4">
        {picture ? <Image unoptimized src={picture} width={64} height={64} alt="" className="size-16 rounded-full object-cover" /> : <span className="grid size-16 shrink-0 place-items-center rounded-full bg-app-brand-soft font-heading text-xl font-semibold text-app-brand-ink">{(guest.name?.trim()?.[0] ?? "C").toUpperCase()}</span>}
        <PageHeader eyebrow="Perfil do convidado" title={guest.name || "Convidado sem nome"} description={`Conta criada em ${formatDateTimeInTimeZone(guest.createdAt)}`} />
      </div>
      <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="flex items-center gap-2 text-app-ink-muted"><Mail className="size-4" />E-mail</dt><dd className="mt-1 break-all">{guest.email || "Não informado"}</dd></div>
        <div><dt className="flex items-center gap-2 text-app-ink-muted"><Phone className="size-4" />Telefone</dt><dd className="mt-1">{guest.phone || "Não informado"}</dd></div>
        <div><dt className="flex items-center gap-2 text-app-ink-muted"><ShieldCheck className="size-4" />Acesso</dt><dd className="mt-1">{guest.active === false ? "Suspenso" : guest.emailVerified ? "Ativo e verificado" : "Ativo com migração pendente"}</dd></div>
        <div><dt className="flex items-center gap-2 text-app-ink-muted"><CreditCard className="size-4" />Plano e créditos</dt><dd className="mt-1">Não aplicável à conta de convidado</dd></div>
      </dl>
    </div>
    <AppSurface as="section" className="space-y-4 p-5">
      <div><h2 className="flex items-center gap-2 font-heading text-xl font-semibold"><CalendarDays className="size-5 text-app-brand-ink" />Eventos e participações</h2><p className="mt-1 text-sm text-app-ink-muted">Histórico completo das respostas e solicitações vinculadas ao perfil.</p></div>
      {responses.length + requests.length === 0 ? <EmptyState title="Nenhum evento vinculado" description="Este convidado ainda não respondeu nem solicitou participação em eventos." /> : <ul className="divide-y divide-app-line">
        {responses.map((response) => {
          const event = eventMap.get(String(response.eventId));
          return <li key={`rsvp-${response._id}`} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{event?.eventName || "Evento removido"}</p><p className="text-xs text-app-ink-muted">{event ? `${event.dateOfEvent} às ${event.timeOfEvent}` : String(response.eventId)}</p></div><div className="text-right"><span className="rounded-full bg-app-brand-soft px-3 py-1 text-xs font-semibold text-app-brand-ink">{responseLabels[response.status]}</span>{response.companionCount > 0 && <p className="mt-1 text-xs text-app-ink-muted">+ {response.companionCount} acompanhante(s)</p>}</div></li>;
        })}
        {requests.filter((request) => !responses.some((response) => String(response.eventId) === String(request.eventId))).map((request) => {
          const event = eventMap.get(String(request.eventId));
          return <li key={`request-${request._id}`} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{event?.eventName || "Evento removido"}</p><p className="text-xs text-app-ink-muted">Solicitação de participação</p></div><span className="rounded-full bg-app-surface-muted px-3 py-1 text-xs font-semibold">{requestLabels[request.status]}</span></li>;
        })}
      </ul>}
    </AppSurface>
    <AppSurface as="section" className="space-y-4 p-5">
      <h2 className="font-heading text-xl font-semibold">Gerenciar conta</h2>
      <AdminAccountManager kind="guest" id={id} name={guest.name || ""} email={guest.email || ""} phone={guest.phone || ""} active={guest.active !== false} />
    </AppSurface>
  </AppPage>;
}
