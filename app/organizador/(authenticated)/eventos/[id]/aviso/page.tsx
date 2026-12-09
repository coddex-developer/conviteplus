import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { EventBroadcastClient } from "@/components/dashboard/event-broadcast-client";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getOrganizerPageEvent } from "@/lib/organizer-page";

async function OrganizerBroadcast({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  if (event.ticketingMode) { const scope = await requireOrganizerPage(); if (await ticketValue("TICKETING_EXPERIMENTAL") !== "true" || !await OrganizationMemberDB.exists({ ...scope, role: "owner", active: true })) notFound(); }
  return <div className="space-y-4"><p className="text-sm text-app-ink-muted">{event.ticketingMode ? "Envie uma mensagem aos titulares atuais de ingressos emitidos. Contas sem e-mail verificado ou que desativaram notificações ficam fora da seleção." : "Escolha os convidados e confira a prévia antes de enviar."} <Link href={`/organizador/eventos/${id}/emails`} className="font-medium text-app-brand-ink underline">Consultar histórico de envios</Link></p><EventBroadcastClient eventId={id} organizer /></div>;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando destinatários" />}><OrganizerBroadcast params={params} /></Suspense>;
}
