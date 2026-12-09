import { withApiContract } from "@/shared/http/contract";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getSupportViewer } from "@/lib/support-auth";
import { supportId, supportIdleMs, supportRoles } from "@/lib/support-display";
import { sendSupportEmail } from "@/lib/support-email";
import { getSupportOrganizerProfiles, getSupportGuestProfiles } from "@/lib/support-organizer-profile";
import SupportMessageDB from "@/models/SupportMessageDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

type Context = { params: Promise<{ id: string }> };
const messageSchema = z.object({ text: z.string().trim().min(1).max(4000), requestId: z.uuid() }).strict();
const actionSchema = z.union([
  z.object({ action: z.enum(["reopen", "resolve"]) }).strict(),
  z.object({ action: z.literal("read"), at: z.iso.datetime() }).strict(),
]);

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

async function access(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role"));
  if (!role.success || !supportId.test(id)) return { failure: error("Chamado inválido.", 400) };
  const viewer = await getSupportViewer(request, role.data);
  if (!viewer) return { failure: error("Entre na sua conta para continuar.", 401) };
  return { viewer, filter: { _id: id, ...viewer.scope } };
}

async function handleGET(request: NextRequest, context: Context) {
  const result = await access(request, context);
  if (result.failure) return result.failure;
  const before = request.nextUrl.searchParams.get("before");
  if (before && !supportId.test(before)) return error("Histórico inválido.", 400);
  const ticket = await SupportTicketDB.findOne(result.filter).lean();
  if (!ticket) return error("Chamado não encontrado.", 404);

  const cursor = before ? await SupportMessageDB.findOne({ ticketId: ticket._id, _id: before }).select("sentAt").lean() : null;
  if (before && !cursor) return error("Histórico inválido.", 400);
  const rows = await SupportMessageDB.find({
    ticketId: ticket._id,
    ...(cursor && { $or: [{ sentAt: { $lt: cursor.sentAt } }, { sentAt: cursor.sentAt, _id: { $lt: cursor._id } }] }),
  }).sort({ sentAt: -1, _id: -1 }).limit(101).lean();
  const page = rows.slice(0, 100);
  const history = rows.length <= 100 ? [
    { id: "original", senderRole: ticket.requesterRole, text: ticket.message, sentAt: ticket.createdAt },
    ...(ticket.answer ? [{ id: "answer", senderRole: "admin", text: ticket.answer, sentAt: null }] : []),
  ] : [];
  const isAdmin = result.viewer.role === "admin";
  const profile = isAdmin ? (await (ticket.requesterRole === "organizer" ? getSupportOrganizerProfiles([ticket.requesterId]) : getSupportGuestProfiles([ticket.requesterId]))).get(String(ticket.requesterId)) : undefined;
  return NextResponse.json({
    subject: ticket.subject,
    name: profile?.name || ticket.requesterName || (ticket.requesterRole === "guest" ? "Convidado" : "Organizador"),
    picture: profile?.picture ?? null,
    status: ticket.status,
    expiresAt: ticket.chatExpiresAt ?? null,
    serverNow: Date.now(),
    unreadAt: isAdmin
      ? (ticket.adminUnread ? ticket.lastRequesterMessageAt : null)
      : (ticket.requesterUnread ? ticket.lastAdminMessageAt : null),
    messages: [...history, ...page.toReversed().map((row) => ({
      id: String(row._id), senderRole: row.senderRole, text: row.text, sentAt: row.sentAt,
    }))],
    before: rows.length > 100 ? String(page[99]._id) : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

async function handlePOST(request: NextRequest, context: Context) {
  try {
    const result = await access(request, context);
    if (result.failure) return result.failure;
    const { viewer, filter } = result;
    const body = messageSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return error("Confira a mensagem e tente novamente.", 400);
    const draft = body.data;
    const isAdmin = viewer.role === "admin";
    await SupportMessageDB.init();

    const outcome = await withDbTransaction(async (session) => {
      const messageKey = { requestId: draft.requestId, ticketId: filter._id, senderRole: viewer.role };
      const existing = await SupportMessageDB.exists(messageKey).session(session);
      if (existing) {
        return await SupportTicketDB.exists(filter).session(session) ? { kind: "duplicate" as const } : { kind: "missing" as const };
      }
      const now = new Date();
      const ticket = await SupportTicketDB.findOneAndUpdate({
        ...filter, status: { $ne: "resolved" }, chatExpiresAt: { $gt: now },
      }, { $set: {
        status: isAdmin ? "answered" : "open",
        chatExpiresAt: new Date(now.getTime() + supportIdleMs),
        lastActivityAt: now,
        ...(isAdmin ? { lastAdminMessageAt: now, requesterUnread: true } : { lastRequesterMessageAt: now, adminUnread: true }),
      } }, { session, returnDocument: "after" });
      if (!ticket) {
        return { kind: await SupportTicketDB.exists(filter).session(session) ? "closed" as const : "missing" as const };
      }
      await SupportMessageDB.create([{ ...messageKey, text: draft.text, sentAt: now }], { session });
      if (isAdmin) await recordAudit({
        actorId: viewer.id, role: "admin", organizationId: ticket.organizationId, resourceId: ticket._id,
        action: "support.reply",
      }, session);
      return { kind: "sent" as const, ticket };
    });

    if (outcome.kind === "missing") return error("Chamado não encontrado.", 404);
    if (outcome.kind === "closed") return error("A conversa foi encerrada. Reabra para enviar uma nova mensagem.", 409);
    if (outcome.kind === "sent") {
      after(() => sendSupportEmail(outcome.ticket, isAdmin ? "admin_message" : "requester_message"));
      const ticket = outcome.ticket;
      flushNotificationDeliveriesSoon(isAdmin ? {
        recipientKey: `${ticket.requesterRole}:${ticket.requesterId}${ticket.requesterRole === "organizer" ? `:${ticket.organizationId}` : ""}`,
      } : { includeAdmin: true });
    }
    return NextResponse.json({ saved: true }, { status: outcome.kind === "sent" ? 201 : 200 });
  } catch {
    return error("Não foi possível enviar a mensagem.", 500);
  }
}

async function handlePATCH(request: NextRequest, context: Context) {
  try {
    const result = await access(request, context);
    if (result.failure) return result.failure;
    const { viewer, filter } = result;
    const body = actionSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return error("Ação inválida.", 400);
    const data = body.data;
    const isAdmin = viewer.role === "admin";
    if (data.action === "read") {
      const timeField = isAdmin ? "lastRequesterMessageAt" : "lastAdminMessageAt";
      const unreadField = isAdmin ? "adminUnread" : "requesterUnread";
      await SupportTicketDB.updateOne({ ...filter, [timeField]: new Date(data.at), [unreadField]: true }, {
        $set: { [unreadField]: false },
      }, { timestamps: false });
      return NextResponse.json({ saved: true });
    }

    if (data.action === "resolve" && !isAdmin) return error("Apenas a equipe pode resolver um chamado.", 403);
    const saved = await withDbTransaction(async (session) => {
      const now = new Date();
      const next = data.action === "resolve"
        ? { status: "resolved", chatExpiresAt: null, lastActivityAt: now }
        : { status: "open", chatExpiresAt: new Date(now.getTime() + supportIdleMs), lastActivityAt: now };
      const condition = data.action === "reopen" ? {
        ...(!isAdmin && { status: { $ne: "resolved" as const } }),
        $or: [{ chatExpiresAt: null }, { chatExpiresAt: { $lte: now } }],
      } : { status: { $ne: "resolved" as const } };
      const ticket = await SupportTicketDB.findOneAndUpdate({ ...filter, ...condition }, { $set: next }, { session });
      if (!ticket) return false;
      if (isAdmin) await recordAudit({
        actorId: viewer.id, role: "admin", organizationId: ticket.organizationId, resourceId: ticket._id,
        action: `support.${data.action}`,
      }, session);
      return true;
    });
    return saved ? NextResponse.json({ saved }) : error("O chamado já mudou de situação ou não está disponível.", 409);
  } catch {
    return error("Não foi possível atualizar o chamado.", 500);
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/atendimento/[id]",
  kind: "private",
  authorize: async (request) => { const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role")); const actor = role.success ? await getSupportViewer(request, role.data) : null; return actor ? { subject: actor.role + ":" + actor.id } : null; },
  body: { type: "none" },
  origin: "none",
  rate: { limit: 120, seconds: 60 }
}, handleGET);

export const POST = withApiContract({
  method: "POST",
  route: "/api/atendimento/[id]",
  kind: "private",
  authorize: async (request) => { const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role")); const actor = role.success ? await getSupportViewer(request, role.data) : null; return actor ? { subject: actor.role + ":" + actor.id } : null; },
  body: { type: "json", maxBytes: 24576 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePOST);

export const PATCH = withApiContract({
  method: "PATCH",
  route: "/api/atendimento/[id]",
  kind: "private",
  authorize: async (request) => { const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role")); const actor = role.success ? await getSupportViewer(request, role.data) : null; return actor ? { subject: actor.role + ":" + actor.id } : null; },
  body: { type: "json", maxBytes: 1024 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePATCH);
