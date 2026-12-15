import { withApiContract, logApiError } from "@/shared/http/contract";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {allowEmailAuth} from "@/lib/auth-request-guard";
import {sameOrigin} from "@/lib/ticketing/same-origin";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { verifyOtp } from "@/lib/guest-otp";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { endSession, issueSession,clearSessionCookie,revokeSubjectSessions } from "@/lib/session";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { issueSuspendedSession } from "@/lib/suspended-session";

const Login = z.object({
  email: z.email().trim().toLowerCase().max(254),
  code: z.string().trim().regex(/^\d{6}$/),
  organizationId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict();

async function handleGET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login googlePicture profilePicture profilePictureUpdatedAt emailVerifiedAt").lean();
  if (!user) return organizerAuthorizationError();
  return NextResponse.json({ authenticated: true, organizationId: String(scope.organizationId), name: user.name, email: user.login, googlePicture: await resolveProfilePicture("organizer",user) }, { headers: { "Cache-Control": "private, no-store" } });
}

async function handlePOST(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const parsed = Login.safeParse(await readSmallJson(request,2048));
  if (!parsed.success) return NextResponse.json({ message: "Confira o e-mail e o código." }, { status: 400 });
  const { email, code, organizationId } = parsed.data;

  try {
    if(!await allowEmailAuth(request,email,"verify"))return NextResponse.json({message:"Muitas tentativas. Aguarde antes de continuar."},{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}});
    await dbConnect();
    const verification = await verifyOtp(email, "organizer_login", code);
    if (!verification.ok) {
      return NextResponse.json({ message: verification.message }, { status: 401 });
    }

    const result = await withDbTransaction(async (session) => {
      const now = new Date();
      let user = await UserDB.findOne({ role: "organizer", login: email }).session(session);
      if (user && user.active === false) return { kind: "suspended" as const, user };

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
      const response = NextResponse.json({ code: "account_suspended", message: "Esta conta de organizador está suspensa." }, { status: 403 });
      if (result.user.emailVerifiedAt) await issueSuspendedSession(response, "organizer", result.user._id);
      return response;
    }

    const response = NextResponse.json({
      authenticated: true,
      created: result.kind === "created",
      organizationId: String(result.organization._id),
    });
    await issueSession(response, "organizer", result.user._id, result.organization._id);
    if (result.kind === "created") {
      try {
        const { notifyUser } = await import("@/lib/notifications/triggers");
        await notifyUser("organizer_welcome", result.user._id, { organizationId: result.organization._id, dedupeKey: `organizer_welcome:${result.user._id}` });
        const { flushOutboxSoon } = await import("@/lib/notifications/flush");
        flushOutboxSoon(3);
      } catch { logApiError("Falha ao agendar boas-vindas"); }
    }
    return response;
  } catch {
    logApiError("Não foi possível iniciar a sessão de organizador");
    return NextResponse.json({ message: "Não foi possível concluir o acesso." }, { status: 503 });
  }
}

async function handleDELETE(request: NextRequest) {
  if(!sameOrigin(request))return NextResponse.json({message:"Origem não autorizada"},{status:403});
  const response = NextResponse.json({ authenticated: false },{headers:{"Cache-Control":"private, no-store"}});
  if(request.nextUrl.searchParams.get("scope")==="all"){
    const identity=await getOrganizerScope(request);
    if(!identity)return organizerAuthorizationError();
    await revokeSubjectSessions("organizer",identity.userId);
    clearSessionCookie(response,"organizer");
  }else await endSession(request,response,"organizer");
  return response;
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/auth", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/auth", kind: "public",
  body: { type: "json", maxBytes: 2048 }, origin: "same-origin",
  rate: "handler",
  reason: "allowEmailAuth aplica limites de IP e endereço, além de prazo e tentativas de OTP.",
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/auth", kind: "capability",
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
  reason: "Logout revoga somente o cookie apresentado; scope=all exige uma sessão de organizador ativa.",
}, handleDELETE);
