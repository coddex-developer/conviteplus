import {authorizeAdminRoute} from "@/features/platform/server/admin-route-auth";
import {defineRoute} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import type {NextRequest} from "next/server";

const PAGE_SIZE = 20;

const handle=defineRoute<NextRequest,{subject:string}>({
 method:"GET",authorize:authorizeAdminRoute,
 rateLimit:({subject})=>rateLimit("admin:notifications:history",subject,60,60),
 async execute({request}){
  const parsedPage = Number(request.nextUrl.searchParams.get("page") ?? 1);
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0
      ? Math.min(parsedPage, 1000)
      : 1;
  const take = page * PAGE_SIZE;

    await dbConnect();
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const [requestCount, changeCount, requests, changes] = await Promise.all([
      ParticipationRequestDB.countDocuments(adminEventScope),
      RSVPChangeNotificationDB.countDocuments(adminEventScope),
      ParticipationRequestDB.find(adminEventScope)
        .sort({ createdAt: -1, _id: -1 })
        .limit(take)
        .lean(),
      RSVPChangeNotificationDB.find(adminEventScope)
        .sort({ createdAt: -1, _id: -1 })
        .limit(take)
        .lean(),
    ]);

    const eventIds = [
      ...new Set([
        ...requests.map((item) => String(item.eventId)),
        ...changes.map((item) => String(item.eventId)),
      ]),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));
    const combined = [
      ...requests.map((item) => ({
        _id: String(item._id),
        type: "request" as const,
        guestName: item.guestName,
        phone: item.phone,
        status: item.status,
        changes: [],
        createdAt: item.createdAt,
        readAt: item.adminReadAt ?? null,
        dismissedAt: item.adminDismissedAt ?? null,
        event: eventById.get(String(item.eventId)),
      })),
      ...changes.map((item) => ({
        _id: String(item._id),
        type: "change" as const,
        guestName: item.guestName,
        phone: item.phone,
        status: null,
        changes: item.changes,
        createdAt: item.createdAt,
        readAt: item.readAt,
        dismissedAt: item.dismissedAt ?? null,
        event: eventById.get(String(item.eventId)),
      })),
    ]
      .filter(
        (item): item is typeof item & { event: NonNullable<typeof item.event> } =>
          Boolean(item.event),
      )
      .sort((a, b) => {
        const timeDiff =
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return timeDiff || b._id.localeCompare(a._id);
      });

    return {
      notifications: combined.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total: requestCount + changeCount,
        totalPages: Math.max(
          1,
          Math.ceil((requestCount + changeCount) / PAGE_SIZE),
        ),
      },
    };
 }
});
export async function GET(request:NextRequest){return handle(request);}
