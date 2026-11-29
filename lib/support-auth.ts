import { Types } from "mongoose";
import type { NextRequest } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getGuestAccount } from "@/lib/guest-account";
import { accountNeedsMigration, getGuestSessionIdentity } from "@/lib/guest-auth";
import { getOrganizerScope } from "@/lib/organizer-auth";
import type { SupportRole } from "@/lib/support-display";

export type SupportScope = {
  requesterRole: "guest" | "organizer";
  requesterId: Types.ObjectId;
  organizationId: Types.ObjectId | null;
};

export async function getSupportViewer(request: NextRequest, role: SupportRole) {
  if (role === "admin") {
    const admin = await getAdminSession(request);
    return admin ? { role, id: admin.id, scope: undefined } : null;
  }
  if (role === "organizer") {
    const organizer = await getOrganizerScope(request);
    if (!organizer) return null;
    const scope: SupportScope = { requesterRole: role, requesterId: organizer.userId, organizationId: organizer.organizationId };
    return { role, id: String(organizer.userId), scope };
  }
  const identity = await getGuestSessionIdentity(request);
  const guest = identity ? await getGuestAccount(identity.accountId) : null;
  if (!guest || accountNeedsMigration(guest)) return null;
  const scope: SupportScope = { requesterRole: role, requesterId: new Types.ObjectId(String(guest._id)), organizationId: null };
  return { role, id: String(guest._id), scope, guestName: guest.name };
}
