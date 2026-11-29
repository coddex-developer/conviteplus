import { hasActiveGuestAccount } from "@/lib/guest-account";
import { safeGuestReturnTo } from "@/lib/guest-login";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestLoginCodeForm } from "@/components/auth/email-code-form";

type GuestLoginCodePageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default function GuestLoginCodePage({
  searchParams,
}: GuestLoginCodePageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-app-canvas px-4">
          <p className="text-sm text-app-ink-muted">Carregando...</p>
        </main>
      }
    >
      <GuestLoginCodeGate searchParams={searchParams} />
    </Suspense>
  );
}

async function GuestLoginCodeGate({ searchParams }: GuestLoginCodePageProps) {
  const params = await searchParams;
  const returnTo = safeGuestReturnTo(params.next);

  // Com a sessão já criada, o código não é mais necessário.
  if (await hasActiveGuestAccount()) {
    redirect(returnTo);
  }

  return <GuestLoginCodeForm returnTo={returnTo} />;
}
