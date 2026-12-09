import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import UserDB from "@/models/UserDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import type { NotificationPrincipal } from "./auth";
import type { NotificationRole } from "./types";

type StoredPrincipal = { role: NotificationRole; recipientKey: string; subjectId: unknown; organizationId?: unknown };
const validEmail = (value: unknown): value is string => typeof value === "string" && value.length <= 254 && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value);

/** Reauthorize every background delivery against current account and membership state. */
export async function resolveDeliveryRecipient(source: StoredPrincipal): Promise<{ principal: NotificationPrincipal; email: string | null } | null> {
  const id = String(source.subjectId ?? ""), organizationId = source.organizationId ? String(source.organizationId) : undefined;
  if (!Types.ObjectId.isValid(id) || (organizationId && !Types.ObjectId.isValid(organizationId))) return null;
  if (source.recipientKey !== `${source.role}:${id}${source.role === "organizer" && organizationId ? `:${organizationId}` : ""}`) return null;
  await dbConnect();
  const principal: NotificationPrincipal = { role: source.role, recipientKey: source.recipientKey, subjectId: id, ...(organizationId ? { organizationId } : {}) };
  if (source.role === "guest") {
    const guest = await GuestAccountDB.findOne({ _id: id, active: { $ne: false }, emailVerified: true }).select("email").lean();
    if (!guest || !validEmail(guest.email)) return null;
    principal.supportScope = { requesterRole: "guest", requesterId: new Types.ObjectId(id), organizationId: null };
    return { principal, email: guest.email };
  }
  if (source.role !== "admin" && source.role !== "organizer") return null;
  const user = await UserDB.findOne({ _id: id, role: source.role, active: true }).select("login emailVerifiedAt").lean();
  if (!user) return null;
  if (source.role === "admin") {
    if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || user.login !== process.env.ADMIN_USERNAME) return null;
  } else {
    if (!user.emailVerifiedAt || !organizationId) return null;
    const [membership, organization] = await Promise.all([
      OrganizationMemberDB.exists({ organizationId, userId: id, active: true }), OrganizationDB.exists({ _id: organizationId, active: true }),
    ]);
    if (!membership || !organization) return null;
    principal.supportScope = { requesterRole: "organizer", requesterId: new Types.ObjectId(id), organizationId: new Types.ObjectId(organizationId) };
  }
  return { principal, email: user.emailVerifiedAt && validEmail(user.login) ? user.login : null };
}
