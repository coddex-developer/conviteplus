import { notFound } from "next/navigation";
import { OrganizerProfileForm } from "@/components/organizer/organizer-profile-form";
import { requireOrganizerPage } from "@/lib/organizer-page";
import UserDB from "@/models/UserDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  const scope = await requireOrganizerPage();
  const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login").lean();
  if (!user) notFound();

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Perfil" title="Minha conta" description="Revise seus dados de acesso e informações de organização." />
      <div className="space-y-5 rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
        <dl className="text-sm"><dt className="text-app-ink-muted">E-mail de acesso</dt><dd className="break-all">{user.login}</dd></dl>
        <OrganizerProfileForm key={user.name} name={user.name} />
      </div>
    </section>
  );
}
