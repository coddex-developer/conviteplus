import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestLoginCodeForm } from "@/components/auth/email-code-form";
import { GuestAuthLoading } from "@/components/guest/guest-auth-shell";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { safeOrganizerReturnTo } from "@/lib/guest-login";

type Props = { searchParams: Promise<{ next?: string | string[] }> };

async function OrganizerCode({ searchParams }: Props) {
  const [scope, { next }] = await Promise.all([getOrganizerPageScope(), searchParams]);
  const returnTo = safeOrganizerReturnTo(next);
  if (scope) redirect(returnTo);
  return <GuestLoginCodeForm role="organizer" returnTo={returnTo} />;
}

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<GuestAuthLoading label="Carregando acesso…" />}>
      <OrganizerCode searchParams={searchParams} />
    </Suspense>
  );
}
