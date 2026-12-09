import { withApiContract } from "@/shared/http/contract";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { listNotificationFeed, markLegacyOrganizerNotificationsRead } from "@/lib/notification-center/feed";
import type { NotificationPrincipal } from "@/lib/notification-center/auth";

 const MarkRead = z.object({
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100),
  kind: z.literal("billing").optional(),
}).strict();

function principalFor(scope: { userId: unknown; organizationId: unknown }): NotificationPrincipal {
  return { role: "organizer", subjectId: String(scope.userId), organizationId: String(scope.organizationId), recipientKey: `organizer:${scope.userId}:${scope.organizationId}` };
}

async function handleGET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  try {
    await dbConnect();
    const events = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("_id").lean();
    const principal = principalFor(scope);
    const [pending, activity, billing] = await Promise.all([
      ParticipationRequestDB.countDocuments({ eventId: { $in: events.map(event => event._id) }, status: "pending" }),
      listNotificationFeed(principal, { category: "activity", filter: "unread", q: "", page: 1, pageSize: 1 }),
      listNotificationFeed(principal, { category: "billing", filter: "unread", q: "", page: 1, pageSize: 1 }),
    ]);
    return NextResponse.json({ pending, unread: activity.pagination.total, billingUnread: billing.pagination.total }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar os pedidos." }, { status: 500 });
  }
}

async function handlePATCH(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const parsed = MarkRead.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Notificações inválidas", issues: parsed.error.issues }, { status: 400 });
  const body = { ...parsed.data, ids: [...new Set(parsed.data.ids)] };
  await markLegacyOrganizerNotificationsRead(principalFor(scope), body.kind === "billing" ? "billing" : "change", body.ids);
  return NextResponse.json({ ok: true });
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
