import { withApiContract, logApiError } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { requestOtp } from "@/lib/guest-otp";
import { recordAudit } from "@/lib/audit";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

const ProvisionOrganizer = z.object({
  email: z.email().trim().toLowerCase().max(254),
  name: z.string().trim().min(2).max(100),
  organizationName: z.string().trim().min(2).max(100),
}).strict();

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

    const data = ProvisionOrganizer.safeParse(await request.json().catch(() => null));
    if (!data.success) {
      return NextResponse.json({ message: "Confira os dados do organizador.", issues: data.error.issues }, { status: 400 });
    }

    await Promise.all([UserDB.init(), OrganizationDB.init(), OrganizationMemberDB.init()]);
    const session = await mongoose.startSession();
    try {
      const created = await session.withTransaction(async () => {
        const organizer = new UserDB({ role: "organizer", login: data.data.email, name: data.data.name });
        await organizer.save({ session });
        const organization = new OrganizationDB({ name: data.data.organizationName });
        await organization.save({ session });
        await new OrganizationMemberDB({
          userId: organizer._id,
          organizationId: organization._id,
          role: "owner",
        }).save({ session });
        await recordAudit({
          actorId: actor.id,
          role: "admin",
          organizationId: organization._id,
          resourceId: organizer._id,
          action: "organizer.provision",
        }, session);

        return { id: String(organizer._id), organizationId: String(organization._id) };
      });
      const delivery = await requestOtp(data.data.email, "organizer_login").catch(() => null);
      return NextResponse.json({ ...created, emailSent: delivery?.ok === true }, { status: 201 });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail já está cadastrado como organizador." }, { status: 409 });
    }
    logApiError("/api/admin/organizadores");
    return NextResponse.json({ message: "Não foi possível cadastrar o organizador." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/organizadores", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
