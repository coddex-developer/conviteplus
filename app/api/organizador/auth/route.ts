import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { verifyOtp } from "@/lib/guest-otp";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { endSession, issueSession } from "@/lib/session";
import { flushOutboxSoon } from "@/lib/notifications/flush";
import { notifyUser } from "@/lib/notifications/triggers";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import { withDbTransaction } from "@/lib/db-transaction";

const Login = z.object({
  email: z.email().trim().toLowerCase().max(254),
  code: z.string().trim().regex(/^\d{6}$/),
  organizationId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict();

export async function GET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  return NextResponse.json({ authenticated: true, organizationId: String(scope.organizationId) });
}

export async function POST(request: NextRequest) {
  const parsed = Login.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Confira o e-mail e o código." }, { status: 400 });
  const { email, code, organizationId } = parsed.data;

  try {
    await dbConnect();
    const verification = await verifyOtp(email, "organizer_login", code);
    if (!verification.ok) {
      return NextResponse.json({ message: "Código inválido ou expirado. Solicite um novo código." }, { status: 401 });
    }

    const result = await withDbTransaction(async (session) => {
      const now = new Date();
      let user = await UserDB.findOne({ role: "organizer", login: email }).session(session);
      if (user && user.active === false) return { kind: "suspended" as const };

      if (!user) {
        const localName = email.split("@")[0]?.replace(/[._-]+/g, " ").trim();
        const name = localName
          ? localName.split(/\s+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ").slice(0, 100)
          : "Organizador";
        user = await new UserDB({
          role: "organizer",
          login: email,
          name,
          active: true,
          emailVerifiedAt: now,
        }).save({ session });

        const organization = await new OrganizationDB({
          name: `Organização de ${name}`,
        }).save({ session });
        await new OrganizationMemberDB({
          userId: user._id,
          organizationId: organization._id,
          role: "owner",
        }).save({ session });
        await recordAudit({
          actorId: user._id,
          role: "organizer",
          resourceId: user._id,
          organizationId: organization._id,
          action: "organizer.signup_email",
        }, session);
        await notifyUser("organizer_welcome", user._id, {
          organizationId: organization._id, dedupeKey: `organizer_welcome:${user._id}`,
        }, session);
        return { kind: "created" as const, user, organization };
      }

      user.emailVerifiedAt ??= now;
      await user.save({ session });

      const memberships = await OrganizationMemberDB.find({
        userId: user._id,
        active: true,
        ...(organizationId ? { organizationId } : {}),
      }).select("organizationId").session(session).lean();

      let organization = await OrganizationDB.findOne({
        _id: { $in: memberships.map((membership) => membership.organizationId) },
        active: true,
      }).sort({ _id: 1 }).select("_id").session(session).lean();

      if (!organization) {
        const organizationName = user.name?.trim() ? `Organização de ${user.name.trim()}` : "Minha organização";
        organization = await new OrganizationDB({ name: organizationName }).save({ session });
        await new OrganizationMemberDB({
          userId: user._id,
          organizationId: organization._id,
          role: "owner",
        }).save({ session });
        await recordAudit({
          actorId: user._id,
          role: "organizer",
          resourceId: user._id,
          organizationId: organization._id,
          action: "organizer.provision",
        }, session);
      }

      await recordAudit({
        actorId: user._id,
        role: "organizer",
        resourceId: user._id,
        organizationId: organization._id,
        action: "session.login",
      }, session);
      return { kind: "existing" as const, user, organization };
    });

    if (result.kind === "suspended") {
      return NextResponse.json({ message: "Esta conta de organizador está suspensa." }, { status: 403 });
    }

    const response = NextResponse.json({
      authenticated: true,
      created: result.kind === "created",
      organizationId: String(result.organization._id),
    });
    if (result.kind === "created") flushOutboxSoon(5);
    await issueSession(response, "organizer", result.user._id, result.organization._id);
    return response;
  } catch (error) {
    console.error("Não foi possível iniciar a sessão de organizador", error);
    return NextResponse.json({ message: "Não foi possível concluir o acesso." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ authenticated: false });
  await endSession(request, response, "organizer");
  return response;
}
