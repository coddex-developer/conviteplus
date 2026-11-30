import type { GuestAccount } from "@/components/guest/guest-account-settings-dialog";
import { accountNeedsMigration, getGuestSessionFromCookies } from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";

export function guestAccountForClient(account: {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  pendingEmail?: string | null;
  emailVerified?: boolean;
  emailNotificationsEnabled?: boolean;
  googlePicture?: string | null;
  googleSub?: string | null;
}): GuestAccount {
  return {
    name: account.name ?? "",
    phone: account.phone ?? null,
    email: account.pendingEmail ?? account.email ?? null,
    emailVerified: !account.pendingEmail && account.emailVerified === true,
    emailNotificationsEnabled: account.emailNotificationsEnabled !== false,
    googlePicture: account.googlePicture ?? null,
    googleLinked: Boolean(account.googleSub),
    migrationRequired: accountNeedsMigration(account),
  };
}

export async function getGuestAccount(accountId: string) {
  await dbConnect();
  return GuestAccountDB.findOne({ _id: accountId, active: { $ne: false } }).select(
    "name phone email pendingEmail emailVerified emailNotificationsEnabled googlePicture +googleSub",
  ).lean();
}

export async function hasActiveGuestAccount() {
  const session = await getGuestSessionFromCookies();
  if (!session) return false;

  await dbConnect();
  return Boolean(await GuestAccountDB.exists({ _id: session.accountId, active: { $ne: false } }));
}
