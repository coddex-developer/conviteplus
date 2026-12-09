import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { Suspense } from "react";
import { OrganizerGifts } from "@/components/organizer/organizer-gifts";
import { readGiftList } from "@/lib/gift-list";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ id: string }> };

async function Gifts({ params }: Props) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  return <AppPage as="section" className="space-y-5">
    <Link href={`/organizador/eventos/${id}`} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
    <PageHeader eyebrow="Celebração" title="Lista de presentes" description="Organize itens, reservas e recebimentos do evento." />
    <p className="text-sm text-app-ink-muted">Confirme o recebimento dos presentes físicos quando eles chegarem. Contribuições Pix são transferidas diretamente e não têm confirmação automática nesta lista.</p>
    <OrganizerGifts eventId={id} archived={Boolean(event.archivedAt)} items={await readGiftList(id, undefined, true)} />
  </AppPage>;
}

export default function Page({ params }: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando presentes" />}><Gifts params={params} /></Suspense>;
}
