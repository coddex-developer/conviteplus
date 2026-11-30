import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestLoginForm } from "@/components/auth/email-login-form";
import { isGoogleOAuthEnabled } from "@/lib/admin-settings";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { firstSearchParam, safeOrganizerReturnTo } from "@/lib/guest-login";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "ConvitePlus | Entrar como organizador" };

type Props = { searchParams: Promise<{ googleError?: string | string[]; next?: string | string[] }> };

async function OrganizerLogin({ searchParams }: Props) {
  const [scope, { googleError, next }] = await Promise.all([getOrganizerPageScope(), searchParams]);
  const returnTo = safeOrganizerReturnTo(next);
  if (scope) redirect(returnTo);
  return <GuestLoginForm role="organizer" googleEnabled={await isGoogleOAuthEnabled()} googleError={firstSearchParam(googleError) ?? null} returnTo={returnTo} />;
}

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<PageSpinner label="Verificando sessão" />}>
      <OrganizerLogin searchParams={searchParams} />
    </Suspense>
  );
}
