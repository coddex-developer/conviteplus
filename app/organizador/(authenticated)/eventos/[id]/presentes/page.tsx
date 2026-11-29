import Link from "next/link";
import { Suspense } from "react";
import { OrganizerGifts } from "@/components/organizer/organizer-gifts";
import { readGiftList } from "@/lib/gift-list";
import { getOrganizerPageEvent } from "@/lib/organizer-page";

type Props = { params: Promise<{ id: string }> };

async function Gifts({ params }: Props) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  return <section className="space-y-5">
    <Link href={`/organizador/eventos/${id}`} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
    <h1 className="font-heading text-3xl font-semibold">Lista de presentes</h1>
    <OrganizerGifts eventId={id} archived={Boolean(event.archivedAt)} items={await readGiftList(id, undefined, true)} />
  </section>;
}

export default function Page({ params }: Props) {
  return <Suspense fallback={<p role="status">Carregando presentes…</p>}><Gifts params={params} /></Suspense>;
}
