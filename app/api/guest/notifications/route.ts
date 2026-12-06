import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

export async function GET(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const lookup = { accountId: identity.accountId };

  try {
    await dbConnect();
    const responseLookup = { ...lookup, guestResponseAt: { $type: "date" }, guestResponseDismissedAt: null };
    const [notifications, unreadCount, responses, responseUnreadCount] = await Promise.all([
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
      RSVPDB.find(responseLookup).select("eventId status guestResponseAt guestResponseReadAt").sort({ guestResponseAt: -1 }).limit(50).lean(),
      RSVPDB.countDocuments({ ...responseLookup, guestResponseReadAt: null }),
    ]);
    const eventIds = [
      ...new Set([...notifications, ...responses].map((notification) => String(notification.eventId))),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent published archivedAt rsvpDeadline")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: [...notifications.map(notification => ({ ...notification, kind: "participation" as const, noticeAt: notification.updatedAt, noticeReadAt: notification.guestReadAt })), ...responses.map(response => ({ ...response, kind: "rsvp" as const, noticeAt: response.guestResponseAt, noticeReadAt: response.guestResponseReadAt }))].sort((a, b) => new Date(b.noticeAt).getTime() - new Date(a.noticeAt).getTime()).slice(0, 50).flatMap((notification) => {
        const event = eventById.get(String(notification.eventId));
        if (!event) return [];
        return [
          {
            _id: String(notification._id),
            status: notification.status,
            kind: notification.kind,
            updatedAt: notification.noticeAt,
            readAt: notification.noticeReadAt ?? null,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              ...(confirmationDeadlinePassed(event.rsvpDeadline) ? { deadlinePassed: true } : { dateOfEvent: event.dateOfEvent }),
              published: event.published !== false && !event.archivedAt,
            },
          },
        ];
      }),
      unreadCount: unreadCount + responseUnreadCount,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Erro ao carregar notificações do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar suas notificações" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const lookup = { accountId: identity.accountId };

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
    const responseUpdate = await RSVPDB.updateMany({ _id: { $in: result.data.ids }, ...lookup, guestResponseAt: { $type: "date" }, guestResponseReadAt: null, guestResponseDismissedAt: null }, { $set: { guestResponseReadAt: new Date() } }, { timestamps: false });
    return NextResponse.json({ markedRead: update.modifiedCount + responseUpdate.modifiedCount });
  } catch (error) {
    console.error("Erro ao marcar notificações do convidado como lidas:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar suas notificações" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const lookup = { accountId: identity.accountId };

  try {
    await dbConnect();
    const result = await ParticipationRequestDB.updateMany(
      { ...lookup, guestDismissedAt: null },
      { $set: { guestDismissedAt: new Date() } },
    );
    const responseUpdate = await RSVPDB.updateMany({ ...lookup, guestResponseAt: { $type: "date" }, guestResponseDismissedAt: null }, { $set: { guestResponseDismissedAt: new Date() } }, { timestamps: false });
    return NextResponse.json({ cleared: result.modifiedCount + responseUpdate.modifiedCount });
  } catch (error) {
    console.error("Erro ao limpar notificações do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível limpar suas notificações" },
      { status: 500 },
    );
  }
}

