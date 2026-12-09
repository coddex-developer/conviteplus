import { isSameOriginMutation } from "@/shared/http/route";
import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { ImageOwnershipError } from "@/lib/managed-event-images";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { resolveProfilePictures } from "@/lib/shared-profile-picture";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { parseEventUpdate, validOrganizerImage } from "@/lib/event-schema";
import { BillingError } from "@/lib/billing";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { archiveOrganizerEvent, getOrganizerEvent, InvalidEventScheduleError, MissingCompanionNoticeError, updateOrganizerEvent } from "@/lib/organizer-events";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";

type Context = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
}

async function handleGET(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const event = await getOrganizerEvent(scope, id);
    if (!event) return notFound();

    const parsedPage = Number(request.nextUrl.searchParams.get("page") ?? 1);
    const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 1000) : 1;
    const pageSize = 10;
    const status = request.nextUrl.searchParams.get("status") || "all";
    const search = request.nextUrl.searchParams.get("search")?.trim().slice(0, 100) ?? "";
    if (!["all", "pending", "confirmed", "maybe", "declined"].includes(status)) {
      return NextResponse.json({ message: "Filtro de status inválido." }, { status: 400 });
    }
    const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter: Record<string, unknown> = {
      eventId: event._id,
      ...(status !== "all" ? { status } : {}),
      ...(search ? {
        $or: [
          { name: { $regex: escapeRegex(search), $options: "i" } },
          ...(search.replace(/\D/g, "") ? [{ phone: { $regex: escapeRegex(search.replace(/\D/g, "")), $options: "i" } }] : []),
        ],
      } : {}),
    };
    const [counts, totalMatching] = await Promise.all([
      RSVPDB.aggregate<{ _id: null; pending: number; confirmed: number; maybe: number; declined: number; confirmedPeople: number; confirmedCompanions: number }>([
        { $match: { eventId: event._id } },
        { $group: {
          _id: null,
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          confirmed: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
          maybe: { $sum: { $cond: [{ $eq: ["$status", "maybe"] }, 1, 0] } },
          declined: { $sum: { $cond: [{ $eq: ["$status", "declined"] }, 1, 0] } },
          confirmedPeople: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, { $add: [1, "$companionCount"] }, 0] } },
          confirmedCompanions: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, "$companionCount", 0] } },
        } },
      ]),
      RSVPDB.countDocuments(filter),
    ]);
    const legacyGuests: string[] = event.guests ?? [];
    const legacyMatches = legacyGuests
      .map((name, index) => ({ name, index }))
      .filter(({ name }) => (status === "all" || status === "confirmed") && (!search || name.toLowerCase().includes(search.toLowerCase())));
    const total = totalMatching + legacyMatches.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const legacyPage = legacyMatches.slice(offset, offset + pageSize);
    const rsvpSkip = Math.max(0, offset - legacyMatches.length);
    const rsvpLimit = pageSize - legacyPage.length;
    const rows = rsvpLimit > 0
      ? await RSVPDB.find(filter).sort({ status: 1, name: 1, _id: 1 }).skip(rsvpSkip).limit(rsvpLimit).lean()
      : [];
    const accountIds = rows.flatMap((row) => row.accountId ? [row.accountId] : []);
    const accounts = accountIds.length
      ? await GuestAccountDB.find({ _id: { $in: accountIds } }).select("name email emailVerified googlePicture profilePicture profilePictureUpdatedAt").lean()
      : [];
    const pictures = await resolveProfilePictures("guest",accounts);
    const accountMap = new Map(accounts.map((account) => [String(account._id), account]));
    const rsvpStats = counts[0];
    const guestRows = rows.map((guest) => {
      const account = guest.accountId ? accountMap.get(String(guest.accountId)) : undefined;
      return {
        _id: String(guest._id),
        name: account?.name || guest.name,
        phone: guest.phone ?? "",
        email: account?.email ?? null,
        googlePicture: account ? pictures.get(String(account._id)) ?? null : null,
        googleName: account?.name ?? null,
        status: guest.status,
        companionCount: guest.companionCount,
        createdAt: guest.createdAt,
        updatedAt: guest.updatedAt,
      };
    });
    const totalRsvps = await RSVPDB.countDocuments({ eventId: event._id });
    return NextResponse.json({
      event: {
        ...event,
        guests: undefined,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        published: event.published !== false,
        maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
      },
      stats: {
        pending: rsvpStats?.pending ?? 0,
        confirmed: (rsvpStats?.confirmed ?? 0) + legacyGuests.length,
        maybe: rsvpStats?.maybe ?? 0,
        declined: rsvpStats?.declined ?? 0,
        confirmedPeople: (rsvpStats?.confirmedPeople ?? 0) + legacyGuests.length,
        confirmedCompanions: rsvpStats?.confirmedCompanions ?? 0,
        total: totalRsvps + legacyGuests.length,
        legacyConfirmed: legacyGuests.length,
      },
      guests: [
        ...legacyPage.map(({ name, index }) => ({
          _id: `legacy-${index}`, name, phone: "", status: "confirmed", companionCount: 0, legacy: true,
        })),
        ...guestRows,
      ],
      pagination: {
        page: currentPage,
        pageSize,
        total,
        totalPages,
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    logApiError("Não foi possível consultar o evento do organizador");
    return NextResponse.json({ message: "Não foi possível consultar o evento." }, { status: 500 });
  }
}

async function handlePATCH(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    if(!isSameOriginMutation(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
    const rawBody = await request.json().catch(() => null);
    const confirmTicketChange=Boolean(rawBody&&typeof rawBody==="object"&&rawBody.confirmTicketChange===true);
    const preferredKind = typeof rawBody === "object" && rawBody !== null && "benefitKind" in rawBody &&
      (rawBody.benefitKind === "monthly" || rawBody.benefitKind === "package")
      ? rawBody.benefitKind
      : undefined;
    const expectedPublicationCreditCost = rawBody && typeof rawBody === "object" ? rawBody.expectedPublicationCreditCost : undefined;
    if (expectedPublicationCreditCost !== undefined && (typeof expectedPublicationCreditCost !== "number" || !Number.isInteger(expectedPublicationCreditCost) || expectedPublicationCreditCost < 1 || expectedPublicationCreditCost > 100 || preferredKind !== "package" || rawBody.published !== true)) {
      return NextResponse.json({ message: "Confira o custo de publicação." }, { status: 400 });
    }
    const eventFields = typeof rawBody === "object" && rawBody !== null
      ? (() => {
          const copy = { ...rawBody } as Record<string, unknown>;
          delete copy.benefitKind;
          delete copy.confirmTicketChange;
          delete copy.expectedPublicationCreditCost;
          return copy;
        })()
      : rawBody;
    const body = parseEventUpdate(eventFields);
    if (!body.success) {
      return NextResponse.json({ message: "Confira as alterações.", issues: body.error.issues }, { status: 400 });
    }
    if (body.data.image && !validOrganizerImage(body.data.image)) {
      return NextResponse.json({
        message: "Confira a imagem de capa.", issues: [{ path: ["image"], message: "Informe um link HTTPS de imagem." }],
      }, { status: 400 });
    }
    const event = await updateOrganizerEvent(scope, id, body.data, preferredKind,confirmTicketChange,expectedPublicationCreditCost);
    return event ? NextResponse.json({ event }) : notFound();
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    if (error instanceof MissingCompanionNoticeError || error instanceof InvalidEventScheduleError) {
      return NextResponse.json({
        message: error.message,
        issues: error instanceof InvalidEventScheduleError
          ? [{ path: [error.field], message: error.message }]
          : undefined,
      }, { status: 400 });
    }
    logApiError("Não foi possível atualizar o evento do organizador");
    return NextResponse.json({ message: "Não foi possível atualizar o evento." }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return notFound();

    const event = await archiveOrganizerEvent(scope, id);
    return event ? NextResponse.json({ event }) : notFound();
  } catch {
    logApiError("Não foi possível arquivar o evento do organizador");
    return NextResponse.json({ message: "Não foi possível arquivar o evento." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 196608 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos/[id]", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handleDELETE);
