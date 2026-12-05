import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";
import { isValidBrazilianMobile, normalizePhone } from "@/lib/phone";

export async function getOrganizerPublicContact(organizationId: unknown): Promise<string | null> {
  if (!organizationId) return null;
  const organization = await OrganizationDB.findOne({ _id: organizationId, active: true }).select("publicContactUserId").lean();
  if (!organization?.publicContactUserId) return null;
  const member = await OrganizationMemberDB.exists({ organizationId, userId: organization.publicContactUserId, active: true, role: "owner" });
  if (!member) return null;
  const user = await UserDB.findOne({ _id: organization.publicContactUserId, role: "organizer", active: true }).select("phone").lean();
  return user?.phone && isValidBrazilianMobile(user.phone) ? normalizePhone(user.phone) : null;
}
