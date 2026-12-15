import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { suspendedIdentity, type SuspendedRole } from "@/lib/suspended-session";
import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { RestrictedAccountPanel } from "@/components/support/restricted-account-panel";

export async function RestrictedAccountPage({ role }: { role: SuspendedRole }) {
  const identity = await suspendedIdentity(await cookies(), role);
  if (!identity) redirect(role === "organizer" ? "/entrar" : "/convidado/entrar");
  return <AppThemeBoundary><RestrictedAccountPanel role={role} name={identity.name} /></AppThemeBoundary>;
}
