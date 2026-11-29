import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import UserDB from "@/models/UserDB";

const Profile = z.object({ name: z.string().trim().min(2).max(100) }).strict();

export async function PATCH(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const data = Profile.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Informe um nome válido." }, { status: 400 });
    const modified = await withDbTransaction(async (session) => {
      const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name").session(session);
      if (!user) return false;
      if (user.name !== data.data.name) {
        user.name = data.data.name;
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
