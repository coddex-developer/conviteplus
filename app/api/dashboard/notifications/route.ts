import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

async function handleGET(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const requestedPage = Number(request.nextUrl.searchParams.get("page"));
    const page =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? Math.min(requestedPage, 1000)
        : 1;
    const pageSize = 10;
    const [total, pending, applications, changes, changesUnread, requestsUnread] = await Promise.all([
      ParticipationRequestDB.countDocuments({ ...adminEventScope, adminDismissedAt: null }),
      ParticipationRequestDB.countDocuments({ ...adminEventScope, status: "pending" }),
      ParticipationRequestDB.aggregate([
        { $match: { ...adminEventScope, adminDismissedAt: null } },
        {
          $addFields: {
            statusOrder: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] },
          },
        },
        { $sort: { statusOrder: 1, createdAt: -1, _id: -1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
      ]),
      RSVPChangeNotificationDB.find(adminEventScope)
        .where({ dismissedAt: null })
        .sort({ createdAt: -1, _id: -1 })
        .limit(pageSize)
        .lean(),
      RSVPChangeNotificationDB.countDocuments({
        ...adminEventScope,
        readAt: null,
        dismissedAt: null,
      }),
      ParticipationRequestDB.countDocuments({
        ...adminEventScope,
        adminReadAt: null,
        adminDismissedAt: null,
      }),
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
            readAt: application.adminReadAt ?? null,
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
      requestsUnread,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      pending,
    });
  } catch  {
    logApiError("/api/dashboard/notifications");
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações" },
      { status: 500 },
    );
  }
}

const MarkChangesReadSchema = z
  .object({
    requestIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).optional(),
    changeIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).optional(),
    ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.requestIds?.length ?? 0) +
        (value.changeIds?.length ?? 0) +
        (value.ids?.length ?? 0) >
      0,
    { message: "Informe ao menos uma notificação" },
  );

async function handlePATCH(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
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
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const now = new Date();
    const changeIds = [
      ...(result.data.changeIds ?? []),
      ...(result.data.ids ?? []),
    ];
    const [requests, changes] = await Promise.all([
      result.data.requestIds?.length
        ? ParticipationRequestDB.updateMany(
            {
              ...adminEventScope,
              _id: { $in: result.data.requestIds },
              adminReadAt: null,
            },
            { $set: { adminReadAt: now } },
            { timestamps: false },
          )
        : Promise.resolve({ modifiedCount: 0 }),
      changeIds.length
        ? RSVPChangeNotificationDB.updateMany(
            { ...adminEventScope, _id: { $in: changeIds }, readAt: null },
            { $set: { readAt: now } },
            { timestamps: false },
          )
        : Promise.resolve({ modifiedCount: 0 }),
    ]);
    return NextResponse.json({
      markedRead: requests.modifiedCount + changes.modifiedCount,
    });
  } catch  {
    logApiError("/api/dashboard/notifications");
    return NextResponse.json(
      { message: "Não foi possível atualizar as notificações" },
      { status: 500 },
    );
  }
}

async function handleDELETE(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const dismissedAt = new Date();
    const [requests, changes] = await Promise.all([
      ParticipationRequestDB.updateMany(
        { ...adminEventScope, adminDismissedAt: null },
        { $set: { adminDismissedAt: dismissedAt } },
        { timestamps: false },
      ),
      RSVPChangeNotificationDB.updateMany(
        { ...adminEventScope, dismissedAt: null },
        { $set: { dismissedAt } },
        { timestamps: false },
      ),
    ]);
    return NextResponse.json({
      cleared: requests.modifiedCount + changes.modifiedCount,
    });
  } catch  {
    logApiError("/api/dashboard/notifications");
    return NextResponse.json(
      { message: "Não foi possível limpar as notificações" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/notifications", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/notifications", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 12288 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/dashboard/notifications", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handleDELETE);
