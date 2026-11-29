import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminOrganizerForm } from "@/components/dashboard/admin-organizer-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const user = await UserDB.findOne({ _id: id, role: "organizer" }).select("name login active emailVerifiedAt").lean();
  if (!user) notFound();
  const members = await OrganizationMemberDB.find({ userId: user._id }).select("organizationId").lean();
  const organizations = await OrganizationDB.find({ _id: { $in: members.map((row) => row.organizationId) } }).select("name").lean();
  return (
    <section className="premium-page max-w-4xl space-y-5 p-4 sm:p-7">
      <Link href="/admin/organizadores" className="text-sm underline underline-offset-4">Voltar aos organizadores</Link>
      <div className="rounded-app-xl border border-app-line bg-app-surface p-5">
        <PageHeader eyebrow="Organizador" title={user.name} />
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-app-ink-muted">E-mail</dt><dd className="break-all">{user.login}</dd></div>
          <div><dt className="text-app-ink-muted">Situação</dt><dd>{user.active ? "Ativo" : "Suspenso"}</dd></div>
          <div><dt className="text-app-ink-muted">Acesso verificado</dt><dd>{user.emailVerifiedAt ? "Sim" : "Primeiro acesso pendente"}</dd></div>
          <div><dt className="text-app-ink-muted">Organização</dt><dd>{organizations.map((row) => row.name).join(", ") || "Sem organização"}</dd></div>
        </dl>
      </div>
      <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <h2 className="font-heading text-xl font-semibold">Gerenciar acesso</h2>
        <AdminOrganizerForm key={String(user.active)} organizer={{ id, active: user.active }} />
      </section>
    </section>
  );
}
