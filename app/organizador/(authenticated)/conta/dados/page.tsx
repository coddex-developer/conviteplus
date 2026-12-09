import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { OrganizerProfileForm } from "@/components/organizer/organizer-profile-form";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import UserDB from "@/models/UserDB";

async function Profile() {
  const scope = await requireOrganizerPage();
  const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login phone googlePicture profilePicture profilePictureUpdatedAt emailVerifiedAt").lean();
  if (!user) notFound();
  return <AppPage as="section" className="mx-auto max-w-3xl space-y-5">
    <Link href="/organizador/conta" className="text-sm font-medium text-app-brand-ink">Voltar à conta</Link>
    <PageHeader eyebrow="Minha conta" title="Dados da conta" description="Gerencie sua foto, nome e telefone." />
    <AppSurface className="space-y-4 p-5 sm:p-6">
      <div><p className="text-sm text-app-ink-muted">E-mail de acesso</p><p className="break-all font-medium">{user.login}</p><p className="mt-1 text-xs text-app-ink-muted">Seu e-mail de autenticação não é alterado por este formulário.</p></div>
      <OrganizerProfileForm candidate={process.env.VERCEL_ENV==="preview"&&process.env.CP_DESIGN_FOUNDATION_PILOT==="true"} key={user.name + "|" + (user.phone ?? "")} name={user.name} phone={user.phone ?? ""} picture={(await resolveProfilePicture("organizer",user)) ?? ""} />
      <Link href="/organizador/conta/seguranca" className="block text-sm font-medium text-app-brand-ink">Gerenciar privacidade e segurança</Link>
    </AppSurface>
  </AppPage>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Carregando dados da conta" />}><Profile /></Suspense>; }
