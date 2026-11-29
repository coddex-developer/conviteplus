import { notFound } from "next/navigation";
import { OrganizerProfileForm } from "@/components/organizer/organizer-profile-form";
import { requireOrganizerPage } from "@/lib/organizer-page";
import UserDB from "@/models/UserDB";

export default async function Page() {
  const scope = await requireOrganizerPage();
  const user = await UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login").lean();
  if (!user) notFound();

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-heading text-3xl font-semibold">Minha conta</h1>
      <div className="space-y-5 rounded-app-xl border border-app-line bg-app-surface p-5">
        <dl className="text-sm"><dt className="text-app-ink-muted">E-mail de acesso</dt><dd className="break-all">{user.login}</dd></dl>
        <OrganizerProfileForm key={user.name} name={user.name} />
      </div>
    </section>
  );
}
