import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { guestLookupFilter } from "@/lib/guest-account";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  const lookup = identity ? guestLookupFilter(identity) : null;
  if (!lookup) {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }

  try {
    await dbConnect();
    const [notifications, unreadCount] = await Promise.all([
      ParticipationRequestDB.find({
        ...lookup,
        guestDismissedAt: null,
      })
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      ParticipationRequestDB.countDocuments({
        ...lookup,
        status: { $in: ["approved", "rejected"] },
        guestReadAt: null,
        guestDismissedAt: null,
      }),
    ]);
    const eventIds = [
      ...new Set(notifications.map((notification) => String(notification.eventId))),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: notifications.flatMap((notification) => {
        const event = eventById.get(String(notification.eventId));
        if (!event) return [];
        return [
          {
            _id: String(notification._id),
            status: notification.status,
            updatedAt: notification.updatedAt,
            readAt: notification.guestReadAt ?? null,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              dateOfEvent: event.dateOfEvent,
            },
          },
        ];
      }),
      unreadCount,
    });
  } catch (error) {
    console.error("Erro ao carregar notificações do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar suas notificações" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const identity = getGuestSessionIdentity(request);
  const lookup = identity ? guestLookupFilter(identity) : null;
  if (!lookup) {
    return NextResponse.json({ markedRead: 0 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }
  const result = z
    .object({
      ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100),
    })
    .strict()
    .safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe notificações válidas" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const update = await ParticipationRequestDB.updateMany(
      {
        _id: { $in: result.data.ids },
        ...lookup,
        status: { $in: ["approved", "rejected"] },
        guestReadAt: null,
      },
      { $set: { guestReadAt: new Date() } },
    );
    return NextResponse.json({ markedRead: update.modifiedCount });
  } catch (error) {
    console.error("Erro ao marcar notificações do convidado como lidas:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar suas notificações" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const identity = getGuestSessionIdentity(request);
  const lookup = identity ? guestLookupFilter(identity) : null;
  if (!lookup) {
    return NextResponse.json({ cleared: 0 });
  }

  try {
    await dbConnect();
    const result = await ParticipationRequestDB.updateMany(
      { ...lookup, guestDismissedAt: null },
      { $set: { guestDismissedAt: new Date() } },
    );
    return NextResponse.json({ cleared: result.modifiedCount });
  } catch (error) {
    console.error("Erro ao limpar notificações do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível limpar suas notificações" },
      { status: 500 },
    );
  }
}

