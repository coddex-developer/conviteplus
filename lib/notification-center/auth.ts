import { Types } from "mongoose";
import type { NextRequest } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { accountNeedsMigration, getGuestSessionIdentity } from "@/lib/guest-auth";
import GuestAccountDB from "@/models/GuestAccountDB";
import dbConnect from "@/lib/mongodb";
import type { SupportScope } from "@/lib/support-auth";
import type { NotificationRole } from "./types";

export type NotificationPrincipal = {
  role: NotificationRole;
  recipientKey: string;
  subjectId: string;
  organizationId?: string;
  supportScope?: SupportScope;
};

export async function resolveNotificationPrincipal(request: NextRequest, role: NotificationRole): Promise<NotificationPrincipal | null> {
  if (role === "admin") {
    const admin = await getAdminSession(request);
    return admin ? { role, recipientKey: `admin:${admin.id}`, subjectId: admin.id } : null;
  }
  if (role === "organizer") {
    const scope = await getOrganizerScope(request);
    if (!scope) return null;
    return {
      role, recipientKey: `organizer:${scope.userId}:${scope.organizationId}`,
      subjectId: String(scope.userId), organizationId: String(scope.organizationId),
      supportScope: { requesterRole: role, requesterId: scope.userId, organizationId: scope.organizationId },
    };
  }
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return null;
  await dbConnect();
  const guest = await GuestAccountDB.findOne({ _id: identity.accountId, active: { $ne: false } })
    .select("email phone emailVerified pendingEmail").lean();
  if (!guest || accountNeedsMigration(guest)) return null;
  return {
    role, recipientKey: `guest:${identity.accountId}`, subjectId: identity.accountId,
    supportScope: { requesterRole: role, requesterId: new Types.ObjectId(identity.accountId), organizationId: null },
  };
}
