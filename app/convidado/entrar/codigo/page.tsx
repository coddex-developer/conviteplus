import { hasActiveGuestAccount } from "@/lib/guest-account";
import { safeGuestReturnTo } from "@/lib/guest-login";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestLoginCodeForm } from "@/components/auth/email-code-form";
import { PageSpinner } from "@/components/ui/page-spinner";

type GuestLoginCodePageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default function GuestLoginCodePage({
  searchParams,
}: GuestLoginCodePageProps) {
  return (
    <Suspense
      fallback={<PageSpinner label="Carregando confirmação de acesso" />}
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
