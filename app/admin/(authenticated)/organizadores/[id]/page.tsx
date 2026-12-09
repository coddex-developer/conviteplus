import { adminListReturn } from "@/features/platform";
import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CreditCard, TicketCheck } from "lucide-react";
import { AdminAccountManager } from "@/components/dashboard/admin-account-manager";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getBillingEntitlements } from "@/lib/billing";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ retorno?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { id } = await params;
  const returnTo = adminListReturn((await searchParams).retorno, "/admin/organizadores");
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const user = await UserDB.findOne({ _id: id, role: "organizer" }).select("name login active emailVerifiedAt").lean();
  if (!user) notFound();
  const members = await OrganizationMemberDB.find({ userId: user._id }).select("organizationId").lean();
  const organizations = await OrganizationDB.find({ _id: { $in: members.map((row) => row.organizationId) } }).select("name").lean();
  const billing = await Promise.all(organizations.map(async (organization) => ({
    id: String(organization._id),
    name: organization.name,
    entitlements: await getBillingEntitlements(organization._id),
  })));
  return (
    <AppPage as="section" className="max-w-4xl space-y-5 p-4 sm:p-7">
      <Link href={returnTo} className="text-sm underline underline-offset-4">Voltar aos organizadores</Link>
      <div className="rounded-app-xl border border-app-line bg-app-surface p-5">
        <PageHeader eyebrow="Organizador" title={user.name} />
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-app-ink-muted">E-mail</dt><dd className="break-all">{user.login}</dd></div>
          <div><dt className="text-app-ink-muted">Situação</dt><dd>{user.active ? "Ativo" : "Suspenso"}</dd></div>
          <div><dt className="text-app-ink-muted">Acesso verificado</dt><dd>{user.emailVerifiedAt ? "Sim" : "Primeiro acesso pendente"}</dd></div>
          <div><dt className="text-app-ink-muted">Organização</dt><dd>{organizations.map((row) => row.name).join(", ") || "Sem organização"}</dd></div>
        </dl>
      </div>
      <section className="grid gap-4 sm:grid-cols-2">
        {billing.length ? billing.map(({ id: organizationId, name, entitlements }) => <article key={organizationId} className="rounded-app-xl border border-app-line bg-app-surface p-5">
          <p className="text-xs font-semibold tracking-[0.14em] text-app-ink-muted uppercase">{name}</p>
          <div className="mt-4 grid gap-4">
            <div className="flex items-start gap-3"><span className="grid size-9 place-items-center rounded-full bg-app-brand-soft text-app-brand-ink"><CreditCard className="size-4" /></span><div><p className="text-sm text-app-ink-muted">Plano atual</p><p className="font-heading font-semibold">{entitlements.subscription?.planName || "Sem assinatura ativa"}</p>{entitlements.subscription?.expiresAt && <p className="text-xs text-app-ink-muted">Válido até {formatDateTimeInTimeZone(entitlements.subscription.expiresAt)}</p>}</div></div>
            <div className="flex items-start gap-3"><span className="grid size-9 place-items-center rounded-full bg-app-success-soft text-app-success-ink"><TicketCheck className="size-4" /></span><div><p className="text-sm text-app-ink-muted">Créditos de publicação</p><p className="font-heading font-semibold">{entitlements.availableCredits}</p><p className="text-xs text-app-ink-muted">{entitlements.availableCredits ? "Disponíveis para novos eventos" : "Nenhum crédito disponível"}</p></div></div>
          </div>
        </article>) : <article className="rounded-app-xl border border-app-line bg-app-surface p-5 text-sm text-app-ink-muted sm:col-span-2">Este organizador não está vinculado a uma organização.</article>}
      </section>
      <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <h2 className="font-heading text-xl font-semibold">Gerenciar conta</h2>
        <AdminAccountManager kind="organizer" id={id} name={user.name} email={user.login} active={user.active} />
      </section>
    </AppPage>
  );
}
