import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EventTemplatesClient } from "@/components/dashboard/event-templates-client";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getOrganizerPageEvent } from "@/lib/organizer-page";

async function OrganizerTemplates({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Garante propriedade do evento antes de renderizar; a API também valida a organização.
  const event = await getOrganizerPageEvent(id);
  if (event.ticketingMode) redirect(`/organizador/eventos/${encodeURIComponent(id)}/ingressos`);
  return <div className="space-y-4"><p className="text-sm text-app-ink-muted">Estes modelos definem as mensagens enviadas por e-mail após cada resposta. Para mudar a aparência do convite, <Link href={`/organizador/eventos/${id}/editar`} className="font-medium text-app-brand-ink underline">abra o estúdio</Link>.</p><EventTemplatesClient eventId={id} organizer /></div>;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando modelos" />}><OrganizerTemplates params={params} /></Suspense>;
}
