import { lockGuestForWrite } from "@/lib/privacy/guard";
import { withApiContract, logApiError } from "@/shared/http/contract";
import dbConnect from "@/lib/mongodb";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { normalizeOtpEmail, verifyOtp } from "@/lib/guest-otp";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import { invitationMayUseEmail, resolveInvitation } from "@/lib/individual-invitations";
import { withDbTransaction } from "@/lib/db-transaction";
import { BillingError, EventPlanLimitError, isEventPublicationActive, requireGuestCapacity } from "@/lib/billing";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import GiftItemDB from "@/models/GiftItemDB";
import { recordRSVPChanges } from "@/lib/rsvp-change-notification";
import { sendRsvpResponseEmails } from "@/lib/rsvp-response-email";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { issueSession } from "@/lib/session";
import { invitationDesignForClient } from "@/lib/invitation-design";
import * as z from "zod";

const RSVPStatusSchema = z.enum(["confirmed", "maybe", "declined"]);
const CompanionCountSchema = z
  .number()
  .int()
  .min(0)
  .refine(Number.isSafeInteger, {
    error: "Informe uma quantidade válida de acompanhantes",
  });
const CreateRSVPSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().max(254).optional(),
  code: z.string().trim().regex(/^\d{6}$/).optional(),
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.default(0),
  childCompanionCount: CompanionCountSchema.optional(),
  invitationToken: z.string().max(60).optional(),
  answers: z.record(z.string().max(80), z.string().trim().max(500)).refine((answers) => Object.keys(answers).length <= 5).default({}),
}).strict();
const UpdateRSVPSchema = z.object({
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.optional(),
  childCompanionCount: CompanionCountSchema.optional(),
}).strict();

type RouteContext = { params: Promise<{ eventId: string }> };

async function findOpenEvent(eventId: string) {
  const event = await EventDB.findOne({ _id: eventId, archivedAt: null, published: true })
    .select("organizationId billingGrant published rsvpDeadline archivedAt allowCompanions maxCompanionsPerGuest allowRsvpChanges invitationPublished invitationDraft");
  if (!event || !(await isEventPublicationActive(event))) {
    return { error: NextResponse.json({ message: "Evento não encontrado" }, { status: 404 }) };
  }
  if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
    return { error: NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 }) };
  }
  return { event };
}

class InvitationChangedError extends Error {}

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}


async function handlePOST(request: NextRequest, { params }: RouteContext) {
  const { eventId } = await params;
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = CreateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados e a resposta", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const identity = await getGuestSessionIdentity(request);
    await dbConnect();
    const dashboardAccess = !result.data.invitationToken && Boolean(identity && await RSVPDB.exists({ eventId, accountId: identity.accountId }));
    const invitation = dashboardAccess ? { kind: "legacy" as const } : await resolveInvitation(eventId, result.data.invitationToken);
    if (!invitation) {
      return NextResponse.json(
        { message: "Use o link de convite enviado pelo organizador" },
        { status: 403 },
      );
    }
    const event = await EventDB.findOne({ _id: eventId, archivedAt: null, published: true })
      .select("organizationId billingGrant published rsvpDeadline archivedAt allowCompanions maxCompanionsPerGuest allowRsvpChanges invitationPublished invitationDraft");
    if (!event || !(await isEventPublicationActive(event))) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
      return NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 });
    }

    let account;
    let accountCreated = false;

    if (identity) {
      account = await GuestAccountDB.findById(identity.accountId);
      if (!account) {
        return NextResponse.json(
          { message: "Conta de convidado não encontrada" },
          { status: 404 },
        );
      }
    } else {
      const email = normalizeOtpEmail(result.data.email ?? "");
      if (!email || !result.data.code) {
        return NextResponse.json(
          { message: "Informe seu e-mail e o código recebido" },
          { status: 400 },
        );
      }
      if (!invitationMayUseEmail(invitation, email)) {
        return NextResponse.json({ message: "Use o e-mail do destinatário do convite." }, { status: 403 });
      }
      const verification = await verifyOtp(email, "rsvp", result.data.code, eventId, invitation.kind === "individual" ? invitation.tokenHash : undefined);
      if (!verification.ok) {
        return NextResponse.json({ message: verification.message }, { status: 401 });
      }
      account = await GuestAccountDB.findOne({ email });
      if (!account) {
        account = await GuestAccountDB.create({
          name: "",
          email,
          emailVerified: true,
          migratedAt: new Date(),
        });
        accountCreated = true;
      } else if (account.active === false) {
        return NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
      } else if (account.emailVerified !== true) {
        return NextResponse.json(
          { message: "Este e-mail ainda precisa ser verificado na conta do convidado." },
          { status: 403 },
        );
      }
    }

    if (account.active === false) return NextResponse.json({ code: "account_suspended", message: "Esta conta está suspensa." }, { status: 403 });
    if (!account.emailVerified) {
      return NextResponse.json({ message: "Verifique seu e-mail para responder ao convite." }, { status: 403 });
    }
    if (!invitationMayUseEmail(invitation, account.email ?? "")) {
      return NextResponse.json({ message: "Entre com o e-mail verificado do destinatário do convite." }, { status: 403 });
    }
    const accountId = String(account._id);
    const phone = account.phone ?? null;
    const name = (result.data.name?.trim() || account.name?.trim() || "Convidado").slice(0, 100);
    const companionCount =
      event.allowCompanions && result.data.status === "confirmed"
        ? result.data.companionCount
        : 0;
    const existing = await RSVPDB.findOne({
      eventId: event._id,
      ...(invitation.kind === "individual" ? { _id: invitation.guestId, accountId: { $in: [null, accountId] } } : { accountId }),
    });
    if ((dashboardAccess || invitation.kind === "individual") && !existing) {
      return NextResponse.json({ message: "Este convite já não está vinculado a um destinatário disponível." }, { status: 409 });
    }
    const preserveAssisted = Boolean(existing && invitation.kind === "individual" && !existing.accountId && existing.status !== "pending" && event.allowRsvpChanges === false);
    if (
      existing &&
      existing.status !== "pending" &&
      event.allowRsvpChanges === false && !preserveAssisted
    ) {
      return NextResponse.json(
        { message: "As alterações de confirmação estão desativadas para este evento" },
        { status: 403 },
      );
    }

    const questions = invitationDesignForClient(event.invitationPublished ?? event.invitationDraft)?.questions ?? [];
    for (const question of questions) {
      const answer = result.data.answers[question.id]?.trim() ?? "";
      if (!preserveAssisted && question.required && !answer) {
        return NextResponse.json({ message: `Responda: ${question.prompt}` }, { status: 400 });
      }
      if (!preserveAssisted && answer && question.type === "choice" && !question.options.includes(answer)) {
        return NextResponse.json({ message: `Escolha uma opção válida para: ${question.prompt}` }, { status: 400 });
      }
    }
    const answers = Object.fromEntries(
      questions.flatMap((question) => {
        const answer = result.data.answers[question.id]?.trim() ?? "";
        return answer ? [[question.id, answer]] : [];
      }),
    );
    if (
      !preserveAssisted && event.maxCompanionsPerGuest != null &&
      companionCount > event.maxCompanionsPerGuest
    ) {
      return NextResponse.json(
        {
          message: `O limite deste evento é de ${event.maxCompanionsPerGuest + 1} pessoa(s), incluindo o convidado principal, adultos e crianças.`,
        },
        { status: 400 },
      );
    }

    const childCompanionCount = result.data.childCompanionCount ?? Math.min(existing?.childCompanionCount ?? 0, companionCount);
    if (!preserveAssisted && childCompanionCount > companionCount) {
      return NextResponse.json({ message: "O número de crianças não pode superar o total de acompanhantes." }, { status: 400 });
    }
    const changed = !existing || !existing.accountId || existing.status !== result.data.status || existing.companionCount !== companionCount || (existing.childCompanionCount ?? 0) !== childCompanionCount || existing.name !== name || JSON.stringify(Object.entries(existing.answers instanceof Map ? Object.fromEntries(existing.answers) : existing.answers ?? {}).sort()) !== JSON.stringify(Object.entries(answers).sort());
    const fields = preserveAssisted ? { accountId, name: existing!.name, phone: phone ?? existing!.phone, status: existing!.status, companionCount: existing!.companionCount ?? 0, childCompanionCount: existing!.childCompanionCount ?? 0, answers: existing!.answers } : { name, accountId, phone: phone ?? existing?.phone ?? null, status: result.data.status, companionCount, childCompanionCount, answers, assistedChannel: null, assistedAt: null, ...(changed ? { guestResponseAt: new Date(), guestResponseReadAt: null, guestResponseDismissedAt: null } : {}) };
    const response = await withDbTransaction(async (session) => {
      if (!await lockGuestForWrite(accountId, session)) return null;
      await requireGuestCapacity(event._id, session, fields.status === "declined" ? 0 : 1 + fields.companionCount, existing?._id);
      if (invitation.kind === "individual" && existing) {
          const valid = await IndividualInvitationDB.updateOne({
            _id: invitation._id, tokenHash: invitation.tokenHash, revokedAt: null, expiresAt: { $gt: new Date() },
            ...(invitation.claimable === true && invitation.email === null ? { claimable: true, email: null } : { email: account.email }),
          }, { $inc: { uses: 1 }, $set: { email: account.email, claimable: false } }, { session });
          if (!valid.modifiedCount) return null;
          const updated = await RSVPDB.findOneAndUpdate({
            _id: existing._id, eventId: event._id, accountId: existing.accountId ?? null,
            updatedAt: existing.updatedAt,
            ...(event.allowRsvpChanges === false ? { status: preserveAssisted ? existing.status : "pending" } : {}),
          }, fields, { session, new: true, runValidators: true });
          if (!updated) throw new InvitationChangedError();
          if (!existing.accountId) {
            await GiftItemDB.updateMany({ eventId: event._id, "reservations.guestId": existing._id }, { $set: { "reservations.$[entry].accountId": account._id } }, { session, arrayFilters: [{ "entry.guestId": existing._id, "entry.accountId": null }] });
            await GiftItemDB.updateMany({ eventId: event._id, "receivedFrom.guestId": existing._id }, { $set: { "receivedFrom.$[entry].accountId": account._id } }, { session, arrayFilters: [{ "entry.guestId": existing._id, "entry.accountId": null }] });
          }
          return updated;
      }
      if (existing) {
        return RSVPDB.findOneAndUpdate({
            _id: existing._id, eventId: event._id, accountId,
            ...(event.allowRsvpChanges === false ? { status: "pending" } : {}),
          }, fields, { session, new: true, runValidators: true });
      }
      return new RSVPDB({ eventId: event._id, ...fields }).save({ session });
    });
    if (!response) {
      return NextResponse.json(
        { message: "A resposta mudou enquanto você preenchia o convite. Recarregue a página." },
        { status: 409 },
      );
    }

    if (!preserveAssisted && result.data.name?.trim() && account.name?.trim() !== name) {
      account.name = name;
      await account.save();
    }

    if (accountCreated && account.email) {
      await sendGuestWelcomeEmail({ email: account.email, name });
    }


    const linkedNow = invitation.kind === "individual" && Boolean(existing && !existing.accountId);
    if (linkedNow || (changed && !preserveAssisted)) {
      try {
        await recordRSVPChanges({
          accountId, eventId: event._id, guestName: name, phone: phone ?? "",
          changes: [
            ...(linkedNow ? [{ field: "accountLinked" as const, from: "Sem conta vinculada", to: "Conta vinculada" }] : []),
            ...(!preserveAssisted && (!existing || existing.status !== response.status) ? [{ field: "status" as const, from: existing?.status ?? "pending", to: response.status }] : []),
            ...(!preserveAssisted && existing && existing.name !== name ? [{ field: "name" as const, from: existing.name, to: name }] : []),
            ...(!preserveAssisted && (existing?.companionCount ?? 0) !== companionCount ? [{ field: "companionCount" as const, from: existing?.companionCount ?? 0, to: companionCount }] : []),
            ...(!preserveAssisted && (existing?.childCompanionCount ?? 0) !== childCompanionCount ? [{ field: "childCompanionCount" as const, from: existing?.childCompanionCount ?? 0, to: childCompanionCount }] : []),
          ],
        });
      } catch { logApiError("/api/rsvp/[eventId]"); }
      if (!preserveAssisted) await sendRsvpResponseEmails({ eventId, accountId, name, status: result.data.status, companionCount, childCompanionCount, updated: Boolean(existing && existing.status !== "pending") });
    }

    const responseJson = NextResponse.json(
      { message: preserveAssisted ? "Conta vinculada. A resposta registrada pelo organizador foi mantida." : "Resposta registrada", responseId: String(response._id), status: response.status, companionCount: response.companionCount ?? 0, childCompanionCount: response.childCompanionCount ?? 0 },
      { status: existing ? 200 : 201 },
    );
    if (!identity) await issueSession(responseJson, "guest", accountId, undefined, { authenticatedAt: new Date(), verifiedEmail: account.email });
    return responseJson;
  } catch (error) {
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (error instanceof InvitationChangedError) return NextResponse.json({ message: "O destinatário mudou. Recarregue a página." }, { status: 409 });
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { message: "Sua resposta para este evento já foi registrada." },
        { status: 409 },
      );
    }
    logApiError("/api/rsvp/[eventId]");
    return NextResponse.json(
      { message: "Não foi possível registrar sua resposta" },
      { status: 500 },
    );
  }
}

async function handlePATCH(request: NextRequest, { params }: RouteContext) {
  const { eventId } = await params;
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = UpdateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira a resposta informada", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const { accountId } = identity;
    const existing = await RSVPDB.findOne({ eventId, accountId })
      .select("name phone status companionCount childCompanionCount");
    if (!existing) {
      return NextResponse.json(
        { message: "Não encontramos uma resposta sua para o evento" },
        { status: 404 },
      );
    }

    const { event, error } = await findOpenEvent(eventId);
    if (error) return error;
    const phone = existing.phone ?? "";
    if (event.allowRsvpChanges === false && existing.status !== "pending") {
      return NextResponse.json(
        { message: "As alterações de confirmação estão desativadas para este evento" },
        { status: 403 },
      );
    }

    const update: { status: string; companionCount?: number } = {
      status: result.data.status,
    };
    if (!event.allowCompanions) {
      update.companionCount = 0;
    } else if (result.data.status !== "confirmed") {
      update.companionCount = 0;
    } else if (
      result.data.companionCount !== undefined
    ) {
      update.companionCount = result.data.companionCount;
    }
    if (
      event.maxCompanionsPerGuest != null &&
      (update.companionCount ?? existing?.companionCount ?? 0) >
        event.maxCompanionsPerGuest
    ) {
      return NextResponse.json(
        {
          message: `O limite deste evento é de ${event.maxCompanionsPerGuest + 1} pessoa(s), incluindo o convidado principal, adultos e crianças.`,
        },
        { status: 400 },
      );
    }

    const count = update.companionCount ?? existing.companionCount ?? 0;
    const childCompanionCount = result.data.childCompanionCount ?? Math.min(existing.childCompanionCount ?? 0, count);
    if (childCompanionCount > count) {
      return NextResponse.json({ message: "O número de crianças não pode superar o total de acompanhantes." }, { status: 400 });
    }
    const response = await withDbTransaction(async (session) => {
      if (!await lockGuestForWrite(accountId, session)) return null;
      await requireGuestCapacity(event._id, session, update.status === "declined" ? 0 : 1 + count, existing._id);
      return RSVPDB.findOneAndUpdate(
      {
        _id: existing._id,
        eventId: event._id,
        accountId,
        ...(event.allowRsvpChanges === false ? { status: "pending" } : {}),
      },
      { ...update, companionCount: count, childCompanionCount, ...((existing.status !== update.status || existing.companionCount !== count || (existing.childCompanionCount ?? 0) !== childCompanionCount) ? { guestResponseAt: new Date(), guestResponseReadAt: null, guestResponseDismissedAt: null } : {}) },
        { session, new: true, runValidators: true },
      );
    });
    if (!response) {
      return NextResponse.json(
        { message: "Não encontramos uma resposta sua para o evento" },
        { status: 404 },
      );
    }
    if (existing.status !== response.status || existing.companionCount !== count || (existing.childCompanionCount ?? 0) !== childCompanionCount) {
      try {
        await recordRSVPChanges({
          accountId, eventId: event._id, guestName: response.name, phone,
          changes: [
            ...(existing.status !== response.status ? [{ field: "status" as const, from: existing.status, to: response.status }] : []),
            ...(existing.companionCount !== count ? [{ field: "companionCount" as const, from: existing.companionCount, to: count }] : []),
            ...((existing.childCompanionCount ?? 0) !== childCompanionCount ? [{ field: "childCompanionCount" as const, from: existing.childCompanionCount ?? 0, to: childCompanionCount }] : []),
          ],
        });
      } catch { logApiError("/api/rsvp/[eventId]"); }
      await sendRsvpResponseEmails({ eventId, accountId, name: response.name, status: result.data.status, companionCount: count, childCompanionCount, updated: existing.status !== "pending" });
    }

    return NextResponse.json({ message: "Resposta atualizada" });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    logApiError("/api/rsvp/[eventId]");
    return NextResponse.json(
      { message: "Não foi possível atualizar sua resposta" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/rsvp/[eventId]",
  kind: "capability",
  body: { type: "json", maxBytes: 24576 },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handlePOST);

export const PATCH = withApiContract({
  method: "PATCH",
  route: "/api/rsvp/[eventId]",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePATCH);
