import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestLoginForm } from "./login-form";

type GuestLoginPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function safeReturnTo(value: string | string[] | undefined) {
  const next = firstValue(value);
  const valid = next && next.startsWith("/") && !next.startsWith("//");
  if (!valid || next.startsWith("/guest/login")) {
    return "/guest/dashboard";
  }
  return next;
}

export default function GuestLoginPage({ searchParams }: GuestLoginPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </main>
      }
    >
      <GuestLoginGate searchParams={searchParams} />
    </Suspense>
  );
}

async function GuestLoginGate({ searchParams }: GuestLoginPageProps) {
  const params = await searchParams;
  const returnTo = safeReturnTo(params.next);

  // Se o convidado já tem uma sessão válida, não o deixe preso na tela de
  // login: manda direto para o destino (dashboard ou o "next" informado).
  if (await hasValidGuestSession()) {
    redirect(returnTo);
  }

  return (
    <GuestLoginForm
      googleError={firstValue(params.googleError) ?? null}
      returnTo={returnTo}
    />
  );
}
