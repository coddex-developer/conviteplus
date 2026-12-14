import { AppPage } from "@/components/ui/app-surfaces";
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
  return <AppPage as="section" className="min-w-0 space-y-4">
    <PageHeader title="Lista de presentes" />
    <p className="text-sm text-app-ink-muted">Confirme a entrega dos presentes físicos. O Pix é transferido diretamente, sem confirmação automática.</p>
    <OrganizerGifts eventId={id} archived={Boolean(event.archivedAt)} items={await readGiftList(id, undefined, true)} />
  </AppPage>;
}

export default function Page({ params }: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando presentes" />}><Gifts params={params} /></Suspense>;
}
