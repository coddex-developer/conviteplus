import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestLoginForm } from "@/components/auth/email-login-form";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { firstSearchParam, safeOrganizerReturnTo } from "@/lib/guest-login";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "ConvitePlus | Entrar como organizador" };

type Props = { searchParams: Promise<{ googleError?: string | string[]; next?: string | string[] }> };

async function OrganizerLogin({ searchParams }: Props) {
  const [scope, { googleError, next }] = await Promise.all([getOrganizerPageScope(), searchParams]);
  const returnTo = safeOrganizerReturnTo(next);
  if (scope) redirect(returnTo);
  let enabled = false;
  let error = firstSearchParam(googleError) ?? null;
  try { enabled = (await getGoogleOAuthSettings()).enabled; }
  catch { console.error("organizer_google_configuration_unreadable"); error ??= "configuration"; }
  return <GuestLoginForm role="organizer" googleEnabled={enabled} googleError={error} returnTo={returnTo} />;
}

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<PageSpinner label="Verificando sessão" />}>
      <OrganizerLogin searchParams={searchParams} />
    </Suspense>
  );
}
