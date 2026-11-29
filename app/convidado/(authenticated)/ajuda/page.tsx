
import Link from "next/link";
import { redirect } from "next/navigation";
import { SupportCenter } from "@/components/support/support-center";
import { accountNeedsMigration, getGuestSessionFromCookies } from "@/lib/guest-auth";
import { getGuestAccount } from "@/lib/guest-account";
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const session = await getGuestSessionFromCookies();
  if (!session) redirect("/convidado/entrar");
  const account = await getGuestAccount(session.accountId);
  if (!account) redirect("/convidado/entrar");
  if (accountNeedsMigration(account)) return <section className="mx-auto max-w-3xl space-y-4 p-6">
    <h1 className="font-heading text-3xl font-semibold">Ajuda e atendimento</h1>
    <p>Verifique seu e-mail em <Link href="/convidado/conta/seguranca" className="underline">Segurança da conta</Link> para abrir chamados.</p>
    <Link href="/ajuda" className="underline">Consultar a Central de Ajuda</Link>
  </section>;
  const { antes } = await searchParams;
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  return <SupportCenter role="guest" requesterId={session.accountId} before={before} />;
}
