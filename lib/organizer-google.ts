import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { googleProfileName, googleProfilePicture } from "@/lib/google-profile";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

export async function authenticateGoogleOrganizer(identity: {
  sub: string; email: string; name?: string; picture?: string; hd?: string;
}) {
  const googleName = googleProfileName(identity.name);
  const googlePicture = googleProfilePicture(identity.picture);
  await UserDB.init();
  const result = await withDbTransaction(async (session) => {
    const linked = await UserDB.findOne({ role: "organizer", googleSub: identity.sub }).select("+googleSub").session(session);
    const user = linked ?? await UserDB.findOne({ role: "organizer", login: identity.email }).select("+googleSub").session(session);
    const authoritative = identity.email.endsWith("@gmail.com") ||
      (typeof identity.hd === "string" && identity.hd.toLowerCase() === identity.email.split("@")[1]);
    if (user && (!user.active || user.login !== identity.email || (user.googleSub && user.googleSub !== identity.sub))) return null;
    if (!linked && !authoritative) return null;

    if (user) {
      const memberships = await OrganizationMemberDB.find({ userId: user._id, active: true }).select("organizationId").session(session);
      const organization = await OrganizationDB.findOne({
        _id: { $in: memberships.map((entry) => entry.organizationId) }, active: true,
      }).sort({ _id: 1 }).session(session);
      if (!organization) return null;
      if (!user.googleSub || !user.emailVerifiedAt ||
        (googleName && user.googleName !== googleName) ||
        (googlePicture && user.googlePicture !== googlePicture)) {
        user.googleSub = identity.sub;
        user.emailVerifiedAt ??= new Date();
        if (googleName) user.googleName = googleName;
        if (googlePicture) user.googlePicture = googlePicture;
        await user.save({ session });
      }
      await recordAudit({ role: "organizer", actorId: user._id, organizationId: organization._id, resourceId: user._id, action: "session.login_google" }, session);
      return { userId: user._id, organizationId: organization._id, created: false };
    }

    const name = googleName || "Organizador";
    const created = await new UserDB({
      role: "organizer", login: identity.email, name, emailVerifiedAt: new Date(), googleSub: identity.sub,
      ...(googleName && { googleName }),
      ...(googlePicture && { googlePicture }),
    }).save({ session });
    const organization = await new OrganizationDB({ name }).save({ session });
    await new OrganizationMemberDB({ userId: created._id, organizationId: organization._id, role: "owner" }).save({ session });
    await recordAudit({ role: "organizer", actorId: created._id, organizationId: organization._id, resourceId: created._id, action: "organizer.signup_google" }, session);
    return { userId: created._id, organizationId: organization._id, created: true };
  });
  if (result?.created) {
    try { const { notifyUser } = await import("@/lib/notifications/triggers"); await notifyUser("organizer_welcome", result.userId, { organizationId: result.organizationId, dedupeKey: `organizer_welcome:${result.userId}` }); } catch (error) { console.error("Falha ao agendar boas-vindas", error); }
  }
  return result ? { userId: result.userId, organizationId: result.organizationId } : null;
}
