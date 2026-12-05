import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { OrganizerMobileSchema } from "@/lib/phone";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";

const Profile = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.union([z.literal(""), OrganizerMobileSchema]).optional(),
}).strict();

export async function PATCH(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const data = Profile.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Confira o nome e informe um celular válido com DDD: (99) 9 9999-9999." }, { status: 400 });
    const modified = await withDbTransaction(async (session) => {
      const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name phone").session(session);
      if (!user) return false;
      const phone = data.data.phone ?? user.phone ?? "";
      if (user.name !== data.data.name || (user.phone ?? "") !== phone) {
        if ((user.phone ?? "") !== phone) {
          await OrganizationDB.updateMany({ publicContactUserId: user._id }, { $set: { publicContactUserId: null } }, { session });
        }
        user.name = data.data.name;
        user.phone = phone || undefined;
        await user.save({ session });
        await recordAudit({
          actorId: scope.userId, role: "organizer", organizationId: scope.organizationId,
          resourceId: user._id, action: "organizer.profile_update",
        }, session);
      }
      return true;
    });
    return modified ? NextResponse.json({ name: data.data.name }) : organizerAuthorizationError();
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar a conta." }, { status: 500 });
  }
}
