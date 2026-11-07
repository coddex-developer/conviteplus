import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const requestedPage = Number(request.nextUrl.searchParams.get("page"));
    const page =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;
    const pageSize = 10;
    const [total, pending, applications, changes, changesUnread] = await Promise.all([
      ParticipationRequestDB.countDocuments(),
      ParticipationRequestDB.countDocuments({ status: "pending" }),
      ParticipationRequestDB.aggregate([
        {
          $addFields: {
            statusOrder: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] },
          },
        },
        { $sort: { statusOrder: 1, createdAt: -1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
      ]),
      RSVPChangeNotificationDB.find()
        .sort({ createdAt: -1 })
        .limit(pageSize)
        .lean(),
      RSVPChangeNotificationDB.countDocuments({ readAt: null }),
    ]);
    const eventIds = [
      ...new Set([
        ...applications.map((application) => String(application.eventId)),
        ...changes.map((change) => String(change.eventId)),
      ]),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: applications.flatMap((application) => {
        const event = eventById.get(String(application.eventId));
        if (!event) return [];
        return [
          {
            _id: String(application._id),
            guestName: application.guestName,
            phone: application.phone,
            status: application.status,
            createdAt: application.createdAt,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              dateOfEvent: event.dateOfEvent,
            },
          },
        ];
      }),
      changes: changes.flatMap((change) => {
        const event = eventById.get(String(change.eventId));
        if (!event) return [];
        return [
          {
            _id: String(change._id),
            guestName: change.guestName,
            phone: change.phone,
            changes: change.changes,
            createdAt: change.createdAt,
            readAt: change.readAt,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              dateOfEvent: event.dateOfEvent,
            },
          },
        ];
      }),
      changesUnread,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      pending,
    });
  } catch (error) {
    console.error("Erro ao carregar notificações do dashboard:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações" },
      { status: 500 },
    );
  }
}

const MarkChangesReadSchema = z
  .object({
    ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(50),
  })
  .strict();

export async function PATCH(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }
  const result = MarkChangesReadSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe as notificações válidas" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    await RSVPChangeNotificationDB.updateMany(
      { _id: { $in: result.data.ids }, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return NextResponse.json({ markedRead: result.data.ids.length });
  } catch (error) {
    console.error("Erro ao marcar notificações como lidas:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar as notificações" },
      { status: 500 },
    );
  }
}
