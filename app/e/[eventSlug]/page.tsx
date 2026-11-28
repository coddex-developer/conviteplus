import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PublicEventPage } from "@/components/public-event-page";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";

async function PublishedEvent({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  if (!/^[a-z0-9-]{1,80}$/i.test(eventSlug)) notFound();
  const byId = /^[a-f0-9]{24}$/i.test(eventSlug);
  await dbConnect();
  const event = await EventDB.findOne({
    ...(byId ? { _id: eventSlug } : { slug: eventSlug }),
    published: { $ne: false },
    archivedAt: null,
  }).select("_id").lean();
  if (!event) notFound();
  return <PublicEventPage id={String(event._id)} reference={eventSlug} />;
}

export default function Page({ params }: { params: Promise<{ eventSlug: string }> }) {
  return <Suspense fallback={<p className="p-6 text-sm" role="status">Carregando evento…</p>}><PublishedEvent params={params} /></Suspense>;
}
