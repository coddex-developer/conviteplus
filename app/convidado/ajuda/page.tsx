
import Link from "next/link";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GuestDashboardShell } from "@/components/guest/guest-dashboard-shell";
import { SupportCenter } from "@/components/support/support-center";
import { accountNeedsMigration, getGuestSessionFromCookies } from "@/lib/guest-auth";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import { PageHeader } from "@/components/ui/page-header";
import { supportId, supportPath } from "@/lib/support-display";
import { PageSpinner } from "@/components/ui/page-spinner";

type SupportPageProps = { searchParams: Promise<{ antes?: string; chamado?: string }> };

export default function Page(props: SupportPageProps) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando suporte" />}>
      <GuestSupportPage {...props} />
    </Suspense>
  );
}

async function GuestSupportPage({ searchParams }: SupportPageProps) {
  const [session, { antes, chamado }] = await Promise.all([getGuestSessionFromCookies(), searchParams]);
  const account = session ? await getGuestAccount(session.accountId) : null;
  if (!account) {
    const loginPath = "/convidado/entrar";
    redirect(typeof chamado === "string" && supportId.test(chamado)
      ? `${loginPath}?${new URLSearchParams({ next: supportPath("guest", chamado) })}`
      : loginPath);
  }

  return (
    <GuestDashboardShell subjectId={String(account._id)} account={guestAccountForClient(account)}>
      {accountNeedsMigration(account) ? (
        <section className="mx-auto max-w-3xl space-y-4 p-6">
          <PageHeader eyebrow="Suporte" title="Ajuda e atendimento" description="Recupere o acesso e encontre respostas rápidas." />
          <p>Verifique seu e-mail em <Link href="/convidado/conta/seguranca" className="underline">Segurança da conta</Link> para abrir chamados.</p>
          <Link href="/ajuda" className="underline">Consultar a Central de Ajuda</Link>
        </section>
      ) : (
        <SupportCenter role="guest" scope={{ requesterRole: "guest", requesterId: new Types.ObjectId(String(account._id)), organizationId: null }}
          before={antes} selected={chamado} />
      )}
    </GuestDashboardShell>
  );
}
