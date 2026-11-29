import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminOrganizerForm } from "@/components/dashboard/admin-organizer-form";
import { EmptyState } from "@/components/ui/empty-state";
import UserDB from "@/models/UserDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const rows = await UserDB.find({ role: "organizer", ...(before ? { _id: { $lt: before } } : {}) })
    .select("name login active").sort({ _id: -1 }).limit(26).lean();
  const page = rows.slice(0, 25);
  return (
    <section className="premium-page space-y-6 p-4 sm:p-7">
      <PageHeader eyebrow="Diretório" title="Organizadores" description="Cadastre, acompanhe e gerencie as organizações da plataforma." />
      <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
        <summary className="cursor-pointer font-heading font-semibold">Cadastrar organizador</summary>
        <div className="mt-4"><AdminOrganizerForm /></div>
      </details>
      {page.length === 0 ? <EmptyState title="Nenhum organizador nesta página" /> : (
        <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
          {page.map((row) => (
            <li key={String(row._id)}>
              <Link href={`/admin/organizadores/${row._id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-app-surface-muted">
                <div className="min-w-0 break-all"><p className="font-medium">{row.name}</p><p className="text-sm text-app-ink-muted">{row.login}</p></div>
                <span className="text-sm">{row.active ? "Ativo" : "Suspenso"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <nav aria-label="Paginação" className="flex gap-4 text-sm">
        {before && <Link href="/admin/organizadores" className="underline">Primeira página</Link>}
        {rows.length > 25 && <Link href={`/admin/organizadores?antes=${page[page.length - 1]._id}`} className="underline">Próxima página</Link>}
      </nav>
    </section>
  );
}
