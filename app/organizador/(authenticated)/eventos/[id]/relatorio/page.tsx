import { redirect } from "next/navigation";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import { organizerReturnHref } from "@/features/events/domain/organizer-list-query";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ retorno?: string | string[] }> }) {
  const { id } = await params;
  await getOrganizerPageEvent(id);
  const returnHref = organizerReturnHref((await searchParams).retorno);
  const base = `/organizador/eventos/${encodeURIComponent(id)}`;
  redirect(returnHref === "/organizador/eventos" ? base : `${base}?retorno=${encodeURIComponent(returnHref)}`);
}
