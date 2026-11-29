import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PublicEventPage } from "@/components/public-event-page";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import { isEventPublicationActive } from "@/lib/billing";

async function PublishedEvent({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  if (!/^[a-z0-9-]{1,80}$/i.test(eventSlug)) notFound();
  const byId = /^[a-f0-9]{24}$/i.test(eventSlug);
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
  return <Suspense fallback={
    <main className="app-scope flex min-h-screen items-center justify-center bg-app-canvas px-4 text-app-ink">
      <div className="w-full max-w-sm rounded-[1.75rem] border border-app-line bg-app-surface p-8 text-center shadow-app-sm">
        <span className="mx-auto block size-12 animate-pulse rounded-full bg-app-brand-soft" />
        <p className="mt-4 text-sm text-app-ink-muted" role="status">Preparando o convite…</p>
      </div>
    </main>
  }><PublishedEvent params={params} /></Suspense>;
}
