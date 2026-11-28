import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { verifyOtp } from "@/lib/guest-otp";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { endSession, issueSession } from "@/lib/session";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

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
    const user = await UserDB.findOne({ role: "organizer", login: email, active: true });
    if (!user || !(await verifyOtp(email, "organizer_login", code)).ok) {
      return NextResponse.json({ message: "Código inválido ou expirado. Solicite um novo código." }, { status: 401 });
    }

    const memberships = await OrganizationMemberDB.find({
      userId: user._id,
      active: true,
      ...(organizationId ? { organizationId } : {}),
    }).select("organizationId").lean();
    const organization = await OrganizationDB.findOne({
      _id: { $in: memberships.map((membership) => membership.organizationId) },
      active: true,
    }).sort({ _id: 1 }).select("_id").lean();
    if (!organization) return organizerAuthorizationError();

    const verifiedUser = await UserDB.findOneAndUpdate(
      { _id: user._id, role: "organizer", active: true },
      { $set: { emailVerifiedAt: new Date() } },
      { new: true },
    ).select("_id");
    if (!verifiedUser) return organizerAuthorizationError();

    await recordAudit({
      actorId: user._id,
      role: "organizer",
      resourceId: user._id,
      organizationId: organization._id,
      action: "session.login",
    });
    const response = NextResponse.json({ authenticated: true, organizationId: String(organization._id) });
    await issueSession(response, "organizer", user._id, organization._id);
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
