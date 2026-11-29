import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestLoginForm } from "@/components/auth/email-login-form";
import { isGoogleOAuthEnabled } from "@/lib/admin-settings";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { firstSearchParam } from "@/lib/guest-login";

export const metadata = { title: "ConvitePlus | Entrar como organizador" };

type Props = { searchParams: Promise<{ googleError?: string | string[] }> };

async function OrganizerLogin({ searchParams }: Props) {
  if (await getOrganizerPageScope()) redirect("/organizador");
  const [{ googleError }, googleEnabled] = await Promise.all([searchParams, isGoogleOAuthEnabled()]);
  return <GuestLoginForm role="organizer" googleEnabled={googleEnabled} googleError={firstSearchParam(googleError) ?? null} returnTo="/organizador" />;
}

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className="p-6 text-sm" role="status">Verificando sessão…</p>}>
      <OrganizerLogin searchParams={searchParams} />
    </Suspense>
  );
}
