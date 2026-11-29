import { hasActiveGuestAccount } from "@/lib/guest-account";
import { firstSearchParam, safeGuestReturnTo } from "@/lib/guest-login";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestLoginForm } from "@/components/auth/email-login-form";
import { isGoogleOAuthEnabled } from "@/lib/admin-settings";

type GuestLoginPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default function GuestLoginPage({ searchParams }: GuestLoginPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-app-canvas px-4">
          <p className="text-sm text-app-ink-muted">Carregando...</p>
        </main>
      }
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

  return (
    <GuestLoginForm
      googleEnabled={await isGoogleOAuthEnabled()}
      googleError={firstSearchParam(params.googleError) ?? null}
      returnTo={returnTo}
    />
  );
}
