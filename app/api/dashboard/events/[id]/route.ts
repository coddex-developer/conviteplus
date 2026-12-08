import { withApiContract, logApiError } from "@/shared/http/contract";
import { resolveProfilePictures } from "@/lib/shared-profile-picture";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { adminAuthorizationError, getAdminSession } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import { activateEventPublication, BillingError, EventPlanLimitError } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };
type GuestStatus = "pending" | "confirmed" | "maybe" | "declined";
const PAGE_SIZE = 10;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePage(value: string | null) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 1000) : 1;
}

const EventSettingsSchema = z
  .object({
    allowRsvpChanges: z.boolean().optional(),
    allowOpenList: z.boolean().optional(),
    published: z.boolean().optional(),
  })
  .strict()
  .refine((settings) => Object.keys(settings).length > 0, {
    error: "Selecione ao menos uma configuração para atualizar",
  });

async function handleGET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id).lean();
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    const requestedPage = parsePage(request.nextUrl.searchParams.get("page"));
    const search = request.nextUrl.searchParams.get("search")?.trim().slice(0, 100) ?? "";
    const requestedStatus = request.nextUrl.searchParams.get("status") ?? "all";
    const validStatuses: GuestStatus[] = ["pending", "confirmed", "maybe", "declined"];
    if (requestedStatus !== "all" && !validStatuses.includes(requestedStatus as GuestStatus)) {
      return NextResponse.json({ message: "Filtro de status inválido" }, { status: 400 });
    }

    const legacyGuests: string[] = event.guests ?? [];
    const searchRegex = search ? new RegExp(escapeRegex(search), "i") : null;
    const filteredLegacy: { name: string; index: number }[] = legacyGuests
      .map((name, index) => ({ name, index }))
      .filter(
        ({ name }) =>
          (requestedStatus === "all" || requestedStatus === "confirmed") &&
          (!searchRegex || searchRegex.test(name)),
      );
    const guestQuery: Record<string, unknown> = { eventId: event._id };
    if (requestedStatus !== "all") guestQuery.status = requestedStatus;
    if (search) {
      const searchConditions: Record<string, unknown>[] = [
        { name: { $regex: escapeRegex(search), $options: "i" } },
      ];
      const normalizedPhoneSearch = search.replace(/\D/g, "");
      if (normalizedPhoneSearch) {
        searchConditions.push({
          phone: { $regex: escapeRegex(normalizedPhoneSearch), $options: "i" },
        });
      }
      guestQuery.$or = searchConditions;
    }

    const counts = await RSVPDB.aggregate<{
      _id: null;
      pending: number;
      confirmed: number;
      maybe: number;
      declined: number;
      confirmedPeople: number;
      confirmedCompanions: number;
    }>([
      { $match: { eventId: event._id } },
      {
        $group: {
          _id: null,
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
          confirmedCompanions: {
            $sum: {
              $cond: [
                { $eq: ["$status", "confirmed"] },
                "$companionCount",
                0,
              ],
            },
          },
        },
      },
    ]);
    const [matchingRsvpCount, allRsvpCount] = await Promise.all([
      RSVPDB.countDocuments(guestQuery),
      RSVPDB.countDocuments({ eventId: event._id }),
    ]);
    const total = filteredLegacy.length + matchingRsvpCount;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * PAGE_SIZE;
    const legacyPage = filteredLegacy.slice(offset, offset + PAGE_SIZE);
    const rsvpSkip = Math.max(0, offset - filteredLegacy.length);
    const rsvpLimit = PAGE_SIZE - legacyPage.length;
    const rsvpPage =
      rsvpLimit > 0
        ? await RSVPDB.find(guestQuery)
            .sort({ status: 1, name: 1, _id: 1 })
            .skip(rsvpSkip)
            .limit(rsvpLimit)
            .lean()
        : [];
    const accountPhones = [...new Set(rsvpPage.map((guest) => guest.phone))];
    const guestAccounts = accountPhones.length
      ? await GuestAccountDB.find({ phone: { $in: accountPhones } })
          .select("phone name email emailVerified googlePicture profilePicture profilePictureUpdatedAt")
          .lean()
      : [];
    const pictures = await resolveProfilePictures("guest",guestAccounts);
    const accountByPhone = new Map(
      guestAccounts.map((account) => [account.phone, account]),
    );
    const guestList = rsvpPage.map((guest) => {
      const account = accountByPhone.get(guest.phone);
      return {
        _id: String(guest._id),
        name: account?.name || guest.name,
        phone: guest.phone,
        email: account?.email ?? null,
        googlePicture: account ? pictures.get(String(account._id)) ?? null : null,
        googleName: account?.name ?? null,
        status: guest.status as GuestStatus,
        companionCount: guest.companionCount,
        createdAt: guest.createdAt,
        updatedAt: guest.updatedAt,
      };
    });
    const legacyGuestList = legacyPage.map(
      ({ name, index }: { name: string; index: number }) => ({
        _id: `legacy-${index}`,
        name,
        phone: "",
        status: "confirmed" as const,
        companionCount: 0,
        legacy: true,
      }),
    );
    const rsvpStats = counts[0];
    const legacyCount = legacyGuests.length;
    const eventData = { ...event, guests: undefined };

    return NextResponse.json({
      event: {
        ...eventData,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        published: event.published !== false,
        maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
      },
      stats: {
        pending: rsvpStats?.pending ?? 0,
        confirmed: (rsvpStats?.confirmed ?? 0) + legacyCount,
        maybe: rsvpStats?.maybe ?? 0,
        declined: rsvpStats?.declined ?? 0,
        confirmedPeople: (rsvpStats?.confirmedPeople ?? 0) + legacyCount,
        confirmedCompanions: rsvpStats?.confirmedCompanions ?? 0,
        total: allRsvpCount + legacyCount,
        legacyConfirmed: legacyCount,
      },
      guests: [...legacyGuestList, ...guestList],
      pagination: { page, pageSize: PAGE_SIZE, total, totalPages },
    });
  } catch (error) {
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    logApiError("/api/dashboard/events/[id]");
    return NextResponse.json(
      { message: "Não foi possível carregar os detalhes do evento" },
      { status: 500 },
    );
  }
}

async function handlePATCH(request: NextRequest, { params }: RouteContext) {
  const actor = await getAdminSession(request);
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = EventSettingsSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Configurações inválidas", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const event = await withDbTransaction(async (session) => {
      const target = await EventDB.findOne({ _id: id, archivedAt: null })
        .select("organizationId")
        .session(session)
        .lean();
      if (!target) return null;
      const grant = result.data.published === true
        ? await activateEventPublication(
            target.organizationId,
            new mongoose.Types.ObjectId(id),
            session,
          )
        : undefined;
      const updated = await EventDB.findOneAndUpdate(
        { _id: id, ...(result.data.published === true ? { archivedAt: null } : {}) },
        { $set: { ...result.data, ...(grant ? { billingGrant: grant } : {}) } },
        { new: true, runValidators: true, session },
      );
      if (!updated) return null;
      await recordAudit({
        actorId: actor.id,
        role: "admin",
        organizationId: updated.organizationId,
        resourceId: updated._id,
        action: "event.settings_update",
      }, session);
      return updated;
    });
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    return NextResponse.json({
      allowRsvpChanges: event.allowRsvpChanges !== false,
      allowOpenList: event.allowOpenList !== false,
      published: event.published !== false,
    });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    logApiError("/api/dashboard/events/[id]");
    return NextResponse.json(
      { message: "Não foi possível atualizar as configurações" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/events/[id]", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/events/[id]", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
