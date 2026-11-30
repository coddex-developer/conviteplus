import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail, Phone, UsersRound } from "lucide-react";
import { AdminGuestForm } from "@/components/dashboard/admin-guest-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { hasValidAdminSession } from "@/lib/admin-auth";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const rows = await GuestAccountDB.find(before ? { _id: { $lt: before } } : {})
    .select("name email phone active createdAt").sort({ _id: -1 }).limit(26).lean();
  const page = rows.slice(0, 25);
  const participation = await RSVPDB.aggregate<{ _id: unknown; total: number }>([
    { $match: { accountId: { $in: page.map((row) => row._id) } } },
    { $group: { _id: "$accountId", total: { $sum: 1 } } },
  ]);
  const totals = new Map(participation.map((row) => [String(row._id), row.total]));
  return <section className="premium-page space-y-6 p-4 sm:p-7">
    <PageHeader eyebrow="Contas" title="Convidados" description="Gerencie perfis, acessos e a participação de todos os convidados." />
    <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
      <summary className="cursor-pointer font-heading font-semibold">Cadastrar convidado</summary>
      <div className="mt-4"><AdminGuestForm /></div>
    </details>
    {page.length === 0 ? <EmptyState title="Nenhum convidado nesta página" /> : <div className="grid gap-3 lg:grid-cols-2">
      {page.map((row) => <Link key={String(row._id)} href={`/admin/convidados/${row._id}`} className="group rounded-app-xl border border-app-line bg-app-surface p-4 shadow-app-xs transition hover:-translate-y-0.5 hover:border-app-brand/35 hover:shadow-app-md">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-app-brand-soft font-heading font-semibold text-app-brand-ink">{(row.name?.trim()?.[0] ?? "C").toUpperCase()}</span>
          <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><h2 className="truncate font-heading font-semibold">{row.name || "Convidado sem nome"}</h2><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${row.active === false ? "bg-app-danger-soft text-app-danger-ink" : "bg-emerald-50 text-emerald-700"}`}>{row.active === false ? "Suspenso" : "Ativo"}</span></div>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-app-ink-muted">{row.email ? <><Mail className="size-3.5" />{row.email}</> : <><Phone className="size-3.5" />{row.phone || "Sem contato"}</>}</p>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-app-ink-muted"><UsersRound className="size-3.5" />{totals.get(String(row._id)) ?? 0} evento(s) respondido(s)</p>
          </div>
        </div>
      </Link>)}
    </div>}
    <nav aria-label="Paginação" className="flex gap-4 text-sm">
      {before && <Link href="/admin/convidados" className="underline">Primeira página</Link>}
      {rows.length > 25 && <Link href={`/admin/convidados?antes=${page[page.length - 1]._id}`} className="underline">Próxima página</Link>}
    </nav>
  </section>;
}
