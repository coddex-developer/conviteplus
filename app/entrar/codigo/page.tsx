import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestLoginCodeForm } from "@/components/auth/email-code-form";
import { GuestAuthLoading } from "@/components/guest/guest-auth-shell";
import { getOrganizerPageScope } from "@/lib/organizer-auth";

async function OrganizerCode() {
  if (await getOrganizerPageScope()) redirect("/organizador");
  return <GuestLoginCodeForm role="organizer" returnTo="/organizador" />;
}

export default function Page() {
  return (
    <Suspense fallback={<GuestAuthLoading label="Carregando acesso…" />}>
      <OrganizerCode />
    </Suspense>
  );
}
