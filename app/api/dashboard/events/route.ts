import { withApiContract, logApiError } from "@/shared/http/contract";
import AuditLogDB from "@/models/AuditLogDB";
import { adminAuthorizationError, getAdminSession } from "@/lib/admin-auth";
import { deleteManagedCloudinaryImage } from "@/lib/cloudinary-assets";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import InvitationDraftDB from "@/models/InvitationDraftDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const PAGE_SIZE = 10;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePage(value: string | null) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 1000) : 1;
}

function transactionsUnavailable(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    /transaction numbers are only allowed|transactions are not supported/i.test(
      error.message,
    )
  );
}

async function handleGET(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const requestedPage = parsePage(request.nextUrl.searchParams.get("page"));
    const search = request.nextUrl.searchParams.get("search")?.trim().slice(0, 100) ?? "";
    const eventFilter = search
      ? {
          $or: ["eventName", "addressOfEvent", "city", "state"].map((field) => ({
            [field]: { $regex: escapeRegex(search), $options: "i" },
          })),
        }
      : {};
    const [total, eventCount] = await Promise.all([
      EventDB.countDocuments(eventFilter),
      EventDB.countDocuments(),
    ]);
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, pageCount);
    const events = await EventDB.find(eventFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean();
    const stats = await RSVPDB.aggregate<{
      _id: mongoose.Types.ObjectId;
      total: number;
      pending: number;
      confirmed: number;
      maybe: number;
      declined: number;
      confirmedPeople: number;
    }>([
      { $match: { eventId: { $in: events.map((event) => event._id) } } },
      {
        $group: {
          _id: "$eventId",
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          confirmed: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
          maybe: { $sum: { $cond: [{ $eq: ["$status", "maybe"] }, 1, 0] } },
          declined: { $sum: { $cond: [{ $eq: ["$status", "declined"] }, 1, 0] } },
          confirmedPeople: {
            $sum: {
              $cond: [
                { $eq: ["$status", "confirmed"] },
                { $add: [1, "$companionCount"] },
                0,
              ],
            },
          },
        },
      },
    ]);
    const statsByEvent = new Map(stats.map((item) => [String(item._id), item]));

    const summaryStats = await RSVPDB.aggregate<{
      _id: null;
      confirmedPeople: number;
      pending: number;
    }>([
      {
        $group: {
          _id: null,
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          confirmedPeople: {
            $sum: {
              $cond: [
                { $eq: ["$status", "confirmed"] },
                { $add: [1, "$companionCount"] },
                0,
              ],
            },
          },
        },
      },
    ]);
    const legacyStats = await EventDB.aggregate<{ _id: null; confirmedPeople: number }>([
      { $project: { guestCount: { $size: { $ifNull: ["$guests", []] } } } },
      { $group: { _id: null, confirmedPeople: { $sum: "$guestCount" } } },
    ]);
    const summary = summaryStats[0];
    const legacyConfirmed = legacyStats[0]?.confirmedPeople ?? 0;

    return NextResponse.json({
      events: events.map(({ guests, ...event }) => {
        const eventStats = statsByEvent.get(String(event._id));
        const legacyCount = guests?.length ?? 0;
        return {
          ...event,
          allowRsvpChanges: event.allowRsvpChanges !== false,
          allowOpenList: event.allowOpenList !== false,
          published: event.published !== false,
          stats: {
            total: (eventStats?.total ?? 0) + legacyCount,
            pending: eventStats?.pending ?? 0,
            confirmed: (eventStats?.confirmed ?? 0) + legacyCount,
            maybe: eventStats?.maybe ?? 0,
            declined: eventStats?.declined ?? 0,
            confirmedPeople:
              (eventStats?.confirmedPeople ?? 0) + legacyCount,
          },
        };
      }),
      pagination: { page, pageSize: PAGE_SIZE, total, totalPages: pageCount },
      summary: {
        events: eventCount,
        pending: (summary?.pending ?? 0),
        confirmedPeople: (summary?.confirmedPeople ?? 0) + legacyConfirmed,
      },
    });
  } catch  {
    logApiError("/api/dashboard/events");
    return NextResponse.json(
      { message: "Não foi possível carregar os eventos" },
      { status: 500 },
    );
  }
}

const BulkDeleteSchema = z
  .object({
    ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100),
  })
  .strict();

async function handleDELETE(request: NextRequest) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }
  const result = BulkDeleteSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Selecione ao menos um evento válido para excluir" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const ids = [...new Set(result.data.ids)];
    const eventsToDelete = await EventDB.find({ _id: { $in: ids } })
      .select("_id image ticketingMode")
      .lean();
    if (eventsToDelete.length === 0) {
      return NextResponse.json(
        { message: "Nenhum dos eventos selecionados foi encontrado" },
        { status: 404 },
      );
    }

    if (eventsToDelete.some(event => event.ticketingMode)) return NextResponse.json({ message: "Eventos com ingressos devem ser arquivados para preservar o histórico." }, { status: 409 });

    const session = await mongoose.startSession();
    let deletedCount = 0;
    try {
      await session.withTransaction(async () => {
        const events = await EventDB.find({ _id: { $in: ids } })
          .select("_id organizationId ticketingMode")
          .session(session)
          .lean();
        if (events.some(event => event.ticketingMode)) throw new Error("EVENT_MODE_CHANGED");
        const eventIds = events.map((event) => event._id);
        if (eventIds.length === 0) return;

        await RSVPDB.deleteMany({ eventId: { $in: eventIds } }, { session });
        await ParticipationRequestDB.deleteMany(
          { eventId: { $in: eventIds } },
          { session },
        );
        await RSVPChangeNotificationDB.deleteMany(
          { eventId: { $in: eventIds } },
          { session },
        );
        await InvitationDraftDB.deleteMany({ eventId: { $in: eventIds } }, { session });
        const deletion = await EventDB.deleteMany(
          { _id: { $in: eventIds } },
          { session },
        );
        await AuditLogDB.insertMany(
          events.map((event) => ({
            actorId: actor.id,
            role: "admin",
            organizationId: event.organizationId,
            resourceId: event._id,
            action: "event.delete",
          })),
          { session },
        );
        deletedCount = deletion.deletedCount;
      });
    } finally {
      await session.endSession();
    }

    if (deletedCount === 0) {
      return NextResponse.json(
        { message: "Nenhum dos eventos selecionados foi encontrado" },
        { status: 404 },
      );
    }
    for (const event of eventsToDelete) {
      try { await deleteManagedCloudinaryImage(event.image, eventsToDelete.map(row => String(row._id))); }
      catch { logApiError("ADMIN_IMAGE_CLEANUP_FAILED"); }
    }
    return NextResponse.json({ deletedCount });
  } catch (error) {
    if (transactionsUnavailable(error)) {
      return NextResponse.json(
        {
          message:
            "A exclusão em lote exige MongoDB configurado como replica set ou cluster Atlas.",
        },
        { status: 503 },
      );
    }
    logApiError("/api/dashboard/events");
    return NextResponse.json(
      { message: "Não foi possível excluir os eventos selecionados" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/events", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/dashboard/events", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handleDELETE);
