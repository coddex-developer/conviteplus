import { PersonalDataControls } from "@/components/privacy/personal-data-controls";
import Link from "next/link";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { OrganizerContactPrivacy } from "@/components/organizer/organizer-contact-privacy";
import { OrganizerFinancialSecurity } from "@/components/organizer/financial-mfa-panel";
import { isValidBrazilianMobile } from "@/lib/phone";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

async function Security() {
  const scope = await requireOrganizerPage();
  const [user, org, owner] = await Promise.all([
    UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("login phone emailVerifiedAt googleName").lean(),
    OrganizationDB.findById(scope.organizationId).select("publicContactUserId").lean(),
    OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }),
  ]);
  if (!user || !org) notFound();
  const enabled = Boolean(org.publicContactUserId && String(org.publicContactUserId) === String(scope.userId));
  const anotherOwner = Boolean(org.publicContactUserId && !enabled);
  return <main className="mx-auto max-w-3xl space-y-5">
    <Link href="/organizador/conta" className="text-sm font-medium text-app-brand-ink">Voltar à conta</Link>
    <PageHeader eyebrow="Minha conta" title="Privacidade e segurança" description="Controle o acesso e a visibilidade do seu contato." />
    <section className="account-edit-card space-y-3">
      <h2 className="font-heading text-lg font-semibold">Segurança da conta</h2>
      <dl className="space-y-3 text-sm"><div><dt className="text-app-ink-muted">E-mail de acesso</dt><dd className="break-all font-medium">{user.login}</dd></div><div><dt className="text-app-ink-muted">Verificação de e-mail</dt><dd>{user.emailVerifiedAt ? "Verificado" : "Pendente"}</dd></div></dl>
      <p className="text-sm text-app-ink-muted">O acesso utiliza código por e-mail ou Google. Sair encerra a sessão deste dispositivo.</p>
    </section>
    <section className="account-edit-card space-y-3">
      <h2 className="font-heading text-lg font-semibold">Contato para convidados</h2>
      <OrganizerContactPrivacy key={String(enabled) + "|" + String(user.phone ?? "")} enabled={enabled} canEnable={Boolean(owner && user.phone && isValidBrazilianMobile(user.phone))} anotherOwner={anotherOwner} />
      <Link href="/organizador/conta/dados" className="text-sm font-medium text-app-brand-ink">Editar celular / WhatsApp</Link>
    </section>
  <OrganizerFinancialSecurity />
  <PersonalDataControls role="organizer"/>
  <RevokeSessions role="organizer"/>
  </main>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Carregando segurança" />}><Security /></Suspense>; }
