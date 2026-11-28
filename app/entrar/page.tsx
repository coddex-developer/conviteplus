import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OrganizerLoginForm } from "@/components/organizer/organizer-login-form";
import { getOrganizerPageScope } from "@/lib/organizer-auth";

export const metadata = { title: "ConvitePlus | Entrar como organizador" };

async function OrganizerLogin() {
  if (await getOrganizerPageScope()) redirect("/organizador");
  return <OrganizerLoginForm />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-6 text-sm" role="status">Verificando sessão…</p>}>
      <OrganizerLogin />
    </Suspense>
  );
}
