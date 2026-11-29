import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/date-format";
import { requireOrganizerPage } from "@/lib/organizer-page";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";

export default async function Page() {
  const scope = await requireOrganizerPage();
  const events = await EventDB.aggregate<{ _id: string; eventName: string; date: Date; guestName: string; requestId: string }>([
    { $match: { organizationId: scope.organizationId, archivedAt: null } },
    { $lookup: {
      from: ParticipationRequestDB.collection.name,
      localField: "_id",
      foreignField: "eventId",
      pipeline: [{ $match: { status: "pending" } }, { $sort: { createdAt: -1 } }, { $limit: 30 }],
      as: "pending",
    } },
    { $unwind: "$pending" },
    { $sort: { "pending.createdAt": -1, "pending._id": -1 } },
    { $limit: 30 },
    { $project: { eventName: 1, date: "$pending.createdAt", guestName: "$pending.guestName", requestId: "$pending._id" } },
  ]);
  return (
    <section className="space-y-5">
      <div><h1 className="font-heading text-3xl font-semibold">Notificações</h1><p className="mt-1 text-sm text-app-ink-muted">Pedidos recentes que ainda precisam de análise.</p></div>
      {events.length === 0 ? <EmptyState title="Nenhum pedido pendente" /> : (
        <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
          {events.map((event) => (
            <li key={String(event.requestId)}>
              <Link href={`/organizador/eventos/${event._id}/confirmacoes`} className="block p-4 hover:bg-app-surface-muted">
                <p className="font-medium">{event.guestName || "Convidado"} · {event.eventName}</p>
                <p className="text-sm text-app-ink-muted">{formatDateTime(event.date.toISOString())}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
