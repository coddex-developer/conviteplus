import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { featureEnabled } from "@/lib/feature-flags";
import { individualInvitationToken, invitationDigest } from "@/lib/individual-invitations";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import { isEventPublicationActive } from "@/lib/billing";

const idSchema = z.string().regex(/^[a-f0-9]{24}$/i);
const issueSchema = z.object({ guestId: idSchema, email: z.email().trim().toLowerCase().max(254), days: z.number().int().min(1).max(90) }).strict();
const revokeSchema = z.object({ guestId: idSchema }).strict();

type Context = { params: Promise<{ id: string }> };

async function handlePOST(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!(await featureEnabled("individualInvitations"))) return NextResponse.json({ message: "A emissão de convites individuais está desativada." }, { status: 403 });
    const { id } = await params;
    const body = issueSchema.safeParse(await request.json().catch(() => null));
    if (!mongoose.isObjectIdOrHexString(id) || !body.success) return NextResponse.json({ message: "Confira o destinatário e a validade do convite." }, { status: 400 });
    const { guestId, email, days } = body.data;
    const token = individualInvitationToken();
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const outcome = await withDbTransaction(async (session) => {
      const event = await EventDB.findOne({
        _id: id,
        organizationId: scope.organizationId,
        archivedAt: null,
        published: true,
      }).select("organizationId billingGrant published").session(session).lean();
      if (!event || !(await isEventPublicationActive(event))) return "missing";
      const guest = await RSVPDB.findOne({ _id: guestId, eventId: event._id }).select("accountId").session(session);
      if (!guest) return "missing";
      if (guest.accountId && !(await GuestAccountDB.exists({ _id: guest.accountId, email, emailVerified: true }).session(session))) return "email";
      const row = await IndividualInvitationDB.findOneAndUpdate({ eventId: event._id, guestId },
        { $set: { email, tokenHash: invitationDigest(token), expiresAt, revokedAt: null, uses: 0 } },
        { upsert: true, new: true, session, runValidators: true });
      await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: row._id, action: "invitation.issue" }, session);
      return "ok";
    });
    if (outcome === "missing") return NextResponse.json({ message: "Evento ativo ou convidado não encontrado." }, { status: 404 });
    if (outcome === "email") return NextResponse.json({ message: "Use o e-mail verificado da conta vinculada." }, { status: 409 });
    return NextResponse.json({ path: `/convite/${id}?token=${token}`, expiresAt }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ message: "Não foi possível emitir o convite." }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    const body = revokeSchema.safeParse(await request.json().catch(() => null));
    if (!mongoose.isObjectIdOrHexString(id) || !body.success) return NextResponse.json({ message: "Selecione um convite." }, { status: 400 });
    const revoked = await withDbTransaction(async (session) => {
      const event = await EventDB.exists({ _id: id, organizationId: scope.organizationId }).session(session);
      if (!event) return false;
      const row = await IndividualInvitationDB.findOneAndUpdate({ eventId: event._id, guestId: body.data.guestId, revokedAt: null },
        { $set: { revokedAt: new Date() } }, { session });
      if (!row) return false;
      await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: row._id, action: "invitation.revoke" }, session);
      return true;
    });
    return revoked ? NextResponse.json({ revoked: true }) : NextResponse.json({ message: "Convite ativo não encontrado." }, { status: 404 });
  } catch { return NextResponse.json({ message: "Não foi possível revogar o convite." }, { status: 500 }); }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/convites", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 2048 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos/[id]/convites", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handleDELETE);
