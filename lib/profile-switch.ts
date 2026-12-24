import { after, NextRequest, NextResponse } from "next/server";
import type { ClientSession, Types } from "mongoose";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { clearSessionCookie, issueSession, readSession, verifiedEmailHash } from "@/lib/session";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import SessionDB from "@/models/SessionDB";

type Role = "guest" | "organizer";
type Input = { from: Role; subjectId: string; action: Role | "create" };
type Identity = NonNullable<Awaited<ReturnType<typeof readSession>>>;
const verifiedGuest = { active: { $ne: false }, emailVerified: true, pendingEmail: null };
const verifiedOrganizer = { role: "organizer", active: true, emailVerifiedAt: { $type: "date" } };

export async function hasLinkedProfile(from: Role, email: string) {
  return Boolean(from === "guest"
    ? await UserDB.exists({ ...verifiedOrganizer, login: email })
    : await GuestAccountDB.exists({ ...verifiedGuest, email }));
}

class SwitchError extends Error {}
const unavailable = "Não foi possível acessar esse perfil. Confira o vínculo da conta.";
const conflict = "Há outra conta aberta neste aparelho. Saia dela antes de trocar de perfil.";
const reauthenticate = "No menu do perfil, saia da conta e entre com o código enviado por e-mail para habilitar a troca.";

async function activeOrganization(userId: Types.ObjectId, session: ClientSession, preferred?: Types.ObjectId) {
  const memberships = await OrganizationMemberDB.find({
    userId, active: true, ...(preferred && { organizationId: preferred }),
  }).select("organizationId").session(session);
  // Follow the same default organization order as email and Google login.
  const organization = await OrganizationDB.findOne({
    _id: { $in: memberships.map(m => m.organizationId) }, active: true,
  }).sort({ _id: 1 }).select("_id").session(session);
  if (!organization) throw new SwitchError(unavailable);
  return organization._id;
}

async function resolveProfiles(input: Input, source: Identity, other: Identity | null, session: ClientSession) {
  if (input.from === "organizer") {
    if (!source.organizationId) throw new SwitchError(unavailable);
    const user = await UserDB.findOne({ ...verifiedOrganizer, _id: source.subjectId }).select("login").session(session);
    if (!user?.login) throw new SwitchError(unavailable);
    const organizationId = await activeOrganization(user._id, session, source.organizationId);
    const guest = await GuestAccountDB.findOne({ ...verifiedGuest, email: user.login }).select("_id").session(session);
    if (!guest) throw new SwitchError(unavailable);
    if (other && String(other.subjectId) !== String(guest._id)) throw new SwitchError(conflict);
    return { guestId: guest._id, userId: user._id, email: user.login, organizationId, created: false };
  }

  const guest = await GuestAccountDB.findOne({ ...verifiedGuest, _id: source.subjectId }).select("email name").session(session);
  if (!guest || !z.email().max(254).safeParse(guest.email).success) throw new SwitchError("Confirme seu e-mail de convidado para continuar.");
  if (source.verifiedEmailHash !== verifiedEmailHash(guest.email)) throw new SwitchError(reauthenticate);
  // Include inactive and unverified records in the lookup. Never replace an existing account.
  const existing = await UserDB.findOne({ role: "organizer", login: guest.email }).select("active emailVerifiedAt").session(session);
  if (other && String(other.subjectId) !== String(existing?._id)) throw new SwitchError(conflict);
  if (existing) {
    if (!existing.active || !(existing.emailVerifiedAt instanceof Date)) throw new SwitchError(unavailable);
    const organizationId = await activeOrganization(existing._id, session, other?.organizationId ?? source.previousOrganizationId);
    return { guestId: guest._id, email: guest.email, userId: existing._id, organizationId, created: false };
  }
  if (input.action !== "create" || source.previousOrganizationId) throw new SwitchError(unavailable);
  const name = guest.name?.trim().slice(0, 100) || "Organizador";
  const user = await new UserDB({ role: "organizer", login: guest.email, name, emailVerifiedAt: new Date() }).save({ session });
  const organization = await new OrganizationDB({ name: "Organização de " + name }).save({ session });
  await new OrganizationMemberDB({ userId: user._id, organizationId: organization._id, role: "owner" }).save({ session });
  return { guestId: guest._id, email: guest.email, userId: user._id, organizationId: organization._id, created: true };
}

async function consume(identity: Identity, role: Role, session: ClientSession) {
  const result = await SessionDB.deleteOne({
    _id: identity._id, subjectId: identity.subjectId, role, expiresAt: { $gt: new Date() },
  }, { session });
  if (result.deletedCount !== 1) throw new SwitchError(reauthenticate);
}

export async function switchProfile(request: NextRequest, input: Input) {
  const target = input.from === "guest" ? "organizer" : "guest";
  const [source, other] = await Promise.all([readSession(request.cookies, input.from), readSession(request.cookies, target)]);
  if (!source || String(source.subjectId) !== input.subjectId || !source.authenticatedAt?.getTime()) {
    return NextResponse.json({ message: reauthenticate }, { status: 401 });
  }
  const authenticatedAt = source.authenticatedAt;
  const destination = input.action === "create" ? "/organizador/eventos/novo?modalidade=convite"
    : target === "guest" ? "/convidado" : "/organizador";
  try {
    const result = await withDbTransaction(async session => {
      const profiles = await resolveProfiles(input, source, other, session);
      const { guestId, userId, organizationId, email, created } = profiles;
      const response = NextResponse.json({ destination });
      await consume(source, input.from, session);
      if (other) await consume(other, target, session);
      clearSessionCookie(response, input.from);
      const security = { authenticatedAt, expiresAt: source.expiresAt, session };
      if (target === "guest") {
        await issueSession(response, target, guestId, undefined, { ...security, verifiedEmail: email, previousOrganizationId: organizationId });
      } else {
        await issueSession(response, target, userId, organizationId, security);
      }
      await recordAudit({ role: "organizer", actorId: userId, resourceId: userId, organizationId,
        action: created ? "organizer.signup_guest" : "session.switch_" + target }, session);
      return { response, created, userId, organizationId };
    });
    if (result.created) after(async () => {
      try {
        const { notifyUser } = await import("@/lib/notifications/triggers");
        await notifyUser("organizer_welcome", result.userId, { organizationId: result.organizationId, dedupeKey: "organizer_welcome:" + result.userId });
      } catch { console.error("Falha ao agendar boas-vindas do organizador"); }
    });
    return result.response;
  } catch (error) {
    if (error instanceof SwitchError) return NextResponse.json({ message: error.message }, { status: 409 });
    throw error;
  }
}
