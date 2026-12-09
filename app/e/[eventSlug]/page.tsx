import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PublicEventPage } from "@/components/public-event-page";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import { isEventPublicationActive } from "@/lib/billing";
import { PageSpinner } from "@/components/ui/page-spinner";

// Convites são acessados por link; a indexação é bloqueada, mas isso não substitui a autorização.
export const metadata = { robots: { index: false, follow: false } };

async function PublishedEvent({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  if (!/^[a-z0-9-]{1,80}$/i.test(eventSlug)) notFound();
  const byId = /^[a-f0-9]{24}$/i.test(eventSlug);
  // Publication grants expire against the request clock, never the prerender clock.
  await connection();
  await dbConnect();
  const event = await EventDB.findOne({
    ...(byId ? { _id: eventSlug } : { slug: eventSlug }),
    published: { $ne: false },
    archivedAt: null,
  }).select("_id organizationId billingGrant").lean();
  if (!event || !(await isEventPublicationActive(event))) notFound();
  return <PublicEventPage id={String(event._id)} reference={eventSlug} />;
}

export default function Page({ params }: { params: Promise<{ eventSlug: string }> }) {
  return <Suspense fallback={<PageSpinner label="Preparando convite" />}><PublishedEvent params={params} /></Suspense>;
}
