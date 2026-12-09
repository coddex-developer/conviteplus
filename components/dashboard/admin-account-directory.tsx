import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { ShieldCheck, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { adminDetailHref } from "@/features/platform";

type Account = { id: string; name: string; email: string; phone: string; active: boolean; verified: boolean; createdAt: string; events?: number };
type Props = { title: string; singular: string; base: string; accounts: Account[]; total: number; active: number; unverified: number; matched: number; query: string; status: string; verification: string; page: number; form: ReactNode };

export function AdminAccountDirectory({ title, singular, base, accounts, total, active, unverified, matched, query, status, verification, page, form }: Props) {
  const url = (target: number) => {
    const params = new URLSearchParams();
    if (query) params.set("busca", query);
    if (status) params.set("status", status);
    if (verification) params.set("verificacao", verification);
    if (target > 1) params.set("pagina", String(target));
    const value = params.toString();
    return value ? `${base}?${value}` : base;
  };
  return <AppPage as="main" className="space-y-6 p-4 sm:p-7">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="font-heading text-2xl font-bold sm:text-3xl">{title}</h1><p className="mt-1 text-sm text-app-ink-muted">Gerencie contas e acessos à plataforma.</p></div>
      <BillingFormPanel title={`Adicionar ${singular}`} floating>{form}</BillingFormPanel>
    </header>
    <section aria-label="Resumo das contas" className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-3">
      {[["Total de contas", total, UsersRound], ["Contas ativas", active, ShieldCheck], ["E-mail não verificado", unverified, ShieldCheck]].map(([label, count, Icon]) => {
        const SummaryIcon = Icon as typeof UsersRound;
        return <article key={String(label)} className="flex items-center gap-3 rounded-xl border border-app-line bg-app-surface p-4 shadow-app-sm"><span className="grid size-10 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink"><SummaryIcon aria-hidden="true" className="size-5" /></span><div><h2 className="text-xs text-app-ink-muted">{String(label)}</h2><p className="text-xl font-bold tabular-nums">{Number(count).toLocaleString("pt-BR")}</p></div></article>;
      })}
    </section>
    <section className="overflow-hidden rounded-xl border border-app-line bg-app-surface shadow-app-sm">
      <div className="border-b border-app-line"><AdminSearchFilters key={url(page)} action={base} query={query} placeholder="Nome, e-mail ou telefone" filters={[
          { name: "status", label: "Status da conta", value: status, options: [{value:"ativo",label:"Ativo"},{value:"suspenso",label:"Suspenso"}] },
          { name: "verificacao", label: "Verificação de e-mail", value: verification, options: [{value:"verificado",label:"Verificado"},{value:"pendente",label:"Não verificado"}] },
        ]} /></div>
      {accounts.length === 0 ? <div className="p-12 text-center"><p className="font-semibold">Nenhuma conta encontrada</p><p className="mt-1 text-sm text-app-ink-muted">Confira a busca e os filtros aplicados.</p><Link href={base} className="mt-4 inline-block text-sm font-semibold text-app-brand-ink">Limpar filtros</Link></div> : <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full text-left text-sm"><thead className="bg-app-surface-muted text-xs text-app-ink-muted"><tr><th scope="col" className="p-4">Nome</th><th scope="col" className="p-4">E-mail / telefone</th>{accounts[0].events !== undefined && <th scope="col" className="p-4">Respostas</th>}<th scope="col" className="p-4">Cadastro</th><th scope="col" className="p-4">Status</th><th scope="col" className="p-4">E-mail</th><th scope="col" className="p-4">Ações</th></tr></thead><tbody className="divide-y divide-app-line">{accounts.map(account => <tr key={account.id} className="hover:bg-app-surface-muted/50"><td className="p-4"><Link href={adminDetailHref(base, account.id, url(page))} className="font-semibold hover:underline">{account.name || "Sem nome"}</Link></td><td className="p-4"><p className="break-all">{account.email || "Sem e-mail"}</p><p className="text-xs text-app-ink-muted">{account.phone || "Sem telefone"}</p></td>{account.events !== undefined && <td className="p-4 tabular-nums">{account.events}</td>}<td className="p-4">{account.createdAt}</td><td className="p-4"><Status active={account.active} /></td><td className="p-4 text-xs">{account.verified ? "Verificado" : "Não verificado"}</td><td className="p-4"><Link href={adminDetailHref(base, account.id, url(page))} className="font-semibold text-app-brand-ink hover:underline">Detalhes</Link></td></tr>)}</tbody></table></div>
        <ul className="divide-y divide-app-line md:hidden">{accounts.map(account => <li key={account.id} className="p-4"><Link href={adminDetailHref(base, account.id, url(page))} className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{account.name || "Sem nome"}</p><p className="mt-1 break-all text-sm text-app-ink-muted">{account.email || account.phone || "Sem contato"}</p><p className="mt-2 text-xs text-app-ink-muted">{account.events !== undefined ? `${account.events} resposta(s) · ` : ""}{account.verified ? "E-mail verificado" : "E-mail não verificado"} · {account.createdAt}</p></div><Status active={account.active} /></Link></li>)}</ul>
      </>}
      <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3 border-t border-app-line p-4 text-sm"><span>{matched.toLocaleString("pt-BR")} conta(s) encontrada(s)</span><div className="flex items-center gap-4">{page > 1 && <Link href={url(page - 1)} className="font-semibold text-app-brand-ink">Anterior</Link>}<span>Página {page}</span>{page * 25 < matched && <Link href={url(page + 1)} className="font-semibold text-app-brand-ink">Próxima</Link>}</div></nav>
    </section>
  </AppPage>;
}

function Status({ active }: { active: boolean }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-app-success-soft text-app-success-ink" : "bg-app-danger-soft text-app-danger-ink"}`}>{active ? "Ativo" : "Suspenso"}</span>;
}
