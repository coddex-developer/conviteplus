import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { uploadProfilePhoto, deleteProfilePhoto } from "@/lib/profile-photo";
import { OrganizerMobileSchema } from "@/lib/phone";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";
import { beginOrganizerFinancialMfa, completeOrganizerFinancialMfa, organizerFinancialMfaError, organizerFinancialMfaStatus, recoverOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";

const FinancialMfaAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mfa_status") }).strict(),
  z.object({ action: z.literal("mfa_enroll") }).strict(),
  z.object({ action: z.literal("mfa_verify"), code: z.string().regex(/^\d{6}$/), recoverySaved: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("mfa_recover"), code: z.string().regex(/^[a-fA-F0-9]{8}(?:-?[a-fA-F0-9]{8}){3}$/) }).strict(),
]);

async function handlePOST(request: NextRequest) {
  const parsed = FinancialMfaAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "MFA_INVALID", message: "Confira a ação e o código do autenticador." }, { status: 400 });
  try {
    const input = parsed.data;
    if (input.action === "mfa_status") return await organizerFinancialMfaStatus(request);
    if (input.action === "mfa_enroll") return await beginOrganizerFinancialMfa(request);
    if (input.action === "mfa_recover") return await recoverOrganizerFinancialMfa(request, input.code);
    return await completeOrganizerFinancialMfa(request, input.code, input.recoverySaved === true);
  } catch (error) { return organizerFinancialMfaError(error); }
}

const Profile = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.union([z.literal(""), OrganizerMobileSchema]).optional(),
  photo: z.string().max(900000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/).optional(),
}).strict();

async function handlePATCH(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const data = Profile.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Confira o nome e informe um celular válido com DDD: (99) 9 9999-9999." }, { status: 400 });
    const newPhoto = data.data.photo ? await uploadProfilePhoto(String(scope.userId), data.data.photo) : undefined;
    const modified = await withDbTransaction(async (session) => {
      const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name phone profilePicture").session(session);
      if (!user) return false;
      const phone = data.data.phone ?? user.phone ?? "";
      const previousPhoto = user.profilePicture as string | undefined;
      if (user.name !== data.data.name || (user.phone ?? "") !== phone || newPhoto) {
        if ((user.phone ?? "") !== phone) {
          await OrganizationDB.updateMany({ publicContactUserId: user._id }, { $set: { publicContactUserId: null } }, { session });
        }
        user.name = data.data.name;
        user.phone = phone || undefined;
        if (newPhoto) { user.profilePicture = newPhoto; user.profilePictureUpdatedAt = new Date(); }
        await user.save({ session });
        await recordAudit({
          actorId: scope.userId, role: "organizer", organizationId: scope.organizationId,
          resourceId: user._id, action: "organizer.profile_update",
        }, session);
      }
      return { previousPhoto };
    });
    if (!modified) {
      if (newPhoto) await deleteProfilePhoto(String(scope.userId), newPhoto).catch(() => console.warn("Profile photo cleanup failed"));
      return organizerAuthorizationError();
    }
    if (newPhoto && modified.previousPhoto && modified.previousPhoto !== newPhoto) {
      await deleteProfilePhoto(String(scope.userId), modified.previousPhoto).catch(() => console.warn("Previous profile photo cleanup failed"));
    }
    return NextResponse.json({ name: data.data.name, ...(newPhoto ? { picture: newPhoto } : {}) });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar a conta." }, { status: 500 });
  }
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/conta", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 1048576 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/conta", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 1024 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
