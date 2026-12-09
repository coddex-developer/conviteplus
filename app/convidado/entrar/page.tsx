import { hasActiveGuestAccount } from "@/lib/guest-account";
import { firstSearchParam, safeGuestReturnTo } from "@/lib/guest-login";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestLoginForm } from "@/components/auth/email-login-form";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { PageSpinner } from "@/components/ui/page-spinner";

type GuestLoginPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default function GuestLoginPage({ searchParams }: GuestLoginPageProps) {
  return (
    <Suspense
      fallback={<PageSpinner label="Carregando acesso do convidado" />}
    >
      <GuestLoginGate searchParams={searchParams} />
    </Suspense>
  );
}

async function GuestLoginGate({ searchParams }: GuestLoginPageProps) {
  const params = await searchParams;
  const returnTo = safeGuestReturnTo(params.next);

  // Se o convidado já tem uma sessão válida, não o deixe preso na tela de
  // login: manda direto para o destino (dashboard ou o "next" informado).
  if (await hasActiveGuestAccount()) {
    redirect(returnTo);
  }

  let enabled = false;
  let error = firstSearchParam(params.googleError) ?? null;
  try { enabled = (await getGoogleOAuthSettings()).enabled; }
  catch { console.error("guest_google_configuration_unreadable"); error ??= "configuration"; }
  return (
    <GuestLoginForm
      googleEnabled={enabled}
      googleError={error}
      returnTo={returnTo}
    />
  );
}
