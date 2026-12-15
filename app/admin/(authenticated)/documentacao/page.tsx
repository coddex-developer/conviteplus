import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { HelpArticleActions } from "@/components/dashboard/help-article-actions";
import { HelpArticleForm } from "@/components/dashboard/help-article-form";
import { AppPage } from "@/components/ui/app-surfaces";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NumberedPagination } from "@/components/ui/numbered-pagination";
import { PageHeader } from "@/components/ui/page-header";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { helpCategories, type HelpArticle } from "@/lib/help-articles";
import { readHelpArticles } from "@/lib/help-content";
import { normalizeHelp, helpCategory } from "@/lib/help-search";
import HelpFeedbackDB from "@/models/HelpFeedbackDB";
import { ArrowUpRight, FileText, Star } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

const labels = { draft: "Rascunho", published: "Publicado", archived: "Arquivado" };
const statusStyles: Record<HelpArticle["state"], string> = {
  published: "bg-app-brand-soft text-app-brand-ink",
  draft: "bg-app-surface-muted text-app-ink",
  archived: "bg-app-surface-muted text-app-ink-muted",
};

type Query = {
  busca?: string;
  estado?: string;
  categoria?: string;
  destaque?: string;
  ordem?: string;
  page?: string;
};

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  const search = typeof query.busca === "string" ? query.busca.trim().slice(0, 100) : "";
  const state = query.estado === "draft" || query.estado === "published" || query.estado === "archived" ? query.estado : "";
  const category = helpCategory(query.categoria);
  const featured = query.destaque === "yes" || query.destaque === "no" ? query.destaque : "";
  const order = query.ordem === "title" || query.ordem === "recent" ? query.ordem : "";
  const all = await readHelpArticles();
  const terms = normalizeHelp(search).split(/\s+/).filter(Boolean);
  const metrics = await HelpFeedbackDB.aggregate<{ _id: null; helpful: number; unhelpful: number; noResult: number }>([
    { $group: { _id: null, helpful: { $sum: "$helpful" }, unhelpful: { $sum: "$unhelpful" }, noResult: { $sum: "$noResult" } } },
  ]).then(rows => rows[0] ?? { helpful: 0, unhelpful: 0, noResult: 0 }).catch(() => null);
  const filtered = all.filter(article => {
    if (state && article.state !== state) return false;
    if (category && article.category !== category) return false;
    if (featured && Boolean(article.featured) !== (featured === "yes")) return false;
    if (!terms.length) return true;
    const content = normalizeHelp([article.title, article.summary, article.body, article.keywords ?? "", helpCategories[article.category]].join(" "));
    return terms.every(term => content.includes(term));
  });
  if (order === "title") filtered.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  if (order === "recent") filtered.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || a.title.localeCompare(b.title, "pt-BR"));

  const size = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(typeof query.page === "string" ? query.page : "1", 10) || 1));
  const visible = filtered.slice((page - 1) * size, page * size);
  const pageLink = (n: number, nextState = state) => {
    const params = new URLSearchParams();
    if (search) params.set("busca", search);
    if (nextState) params.set("estado", nextState);
    if (category) params.set("categoria", category);
    if (featured) params.set("destaque", featured);
    if (order) params.set("ordem", order);
    if (n > 1) params.set("page", String(n));
    return "/admin/documentacao" + (params.size ? "?" + params.toString() : "");
  };
  const counts = [
    { label: "Artigos", value: all.length },
    { label: "Publicados", value: all.filter(a => a.state === "published").length },
    { label: "Rascunhos", value: all.filter(a => a.state === "draft").length },
    { label: "Arquivados", value: all.filter(a => a.state === "archived").length },
  ];
  const tabs = [
    { value: "", label: "Todos" },
    { value: "published", label: "Publicados" },
    { value: "draft", label: "Rascunhos" },
    { value: "archived", label: "Arquivados" },
  ] as const;

  return (
    <AppPage as="section" className="min-w-0 space-y-5 p-4 sm:p-7">
      <PageHeader title="Central de Ajuda" description="Organize, revise e publique os artigos de suporte."
        actions={<>
          <Link href="/ajuda" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
            <ArrowUpRight aria-hidden="true" /> Ver central
          </Link>
          <BillingFormPanel title="Novo artigo" floating><HelpArticleForm /></BillingFormPanel>
        </>} />

      <div className="grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-4">
        {counts.map(metric => (
          <div key={metric.label} className="min-w-0 rounded-app-lg border border-app-line bg-app-surface p-3 sm:p-4">
            <p className="text-xs text-app-ink-muted">{metric.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{metric.value}</p>
          </div>
        ))}
      </div>
      {metrics && (
        <section aria-label="Feedback dos leitores" className="grid min-w-0 grid-cols-2 gap-2">
          <div className="min-w-0 rounded-app-lg border border-app-line bg-app-surface p-3">
            <p className="text-xs text-app-ink-muted">Avaliações positivas</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{metrics.helpful + metrics.unhelpful ? Math.round(metrics.helpful / (metrics.helpful + metrics.unhelpful) * 100) + "%" : "Sem avaliações"}</p>
            <p className="text-xs text-app-ink-muted">{metrics.helpful + metrics.unhelpful} voto(s)</p>
          </div>
          <div className="min-w-0 rounded-app-lg border border-app-line bg-app-surface p-3">
            <p className="text-xs text-app-ink-muted">Falta de conteúdo</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{metrics.noResult}</p>
            <p className="text-xs text-app-ink-muted">Relatos voluntários</p>
          </div>
        </section>
      )}

      <section aria-label="Artigos" className="min-w-0 space-y-3">
        <AdminSearchFilters key={[search, state, category, featured, order].join("|")} action="/admin/documentacao"
          query={search} placeholder="Pesquisar artigos" compact filters={[
            { name: "estado", label: "Estado", value: state, options: Object.entries(labels).map(([value, label]) => ({ value, label })) },
            { name: "categoria", label: "Categoria", value: category, options: Object.entries(helpCategories).map(([value, label]) => ({ value, label })) },
            { name: "destaque", label: "Destaque", value: featured, options: [{ value: "yes", label: "Em destaque" }, { value: "no", label: "Sem destaque" }] },
            { name: "ordem", label: "Ordenação", value: order, options: [{ value: "title", label: "Título A–Z" }, { value: "recent", label: "Atualizados recentemente" }] },
          ]} />
        <nav aria-label="Situação dos artigos" className="flex min-w-0 flex-wrap gap-1 border-b border-app-line pb-2">
          {tabs.map(tab => (
            <Link key={tab.value} href={pageLink(1, tab.value)} aria-current={state === tab.value ? "page" : undefined}
              className={buttonVariants({ variant: state === tab.value ? "secondary" : "ghost", size: "sm", className: "min-h-9 px-2.5" })}>
              {tab.label}
            </Link>
          ))}
        </nav>
        <p role="status" className="text-sm text-app-ink-muted">{filtered.length} artigo(s) encontrado(s)</p>
        {!visible.length ? (
          <EmptyState title="Nenhum artigo neste filtro" description="Tente outro assunto ou remova os filtros." />
        ) : (
          <div data-testid="help-article-list" className="min-w-0 space-y-2 lg:space-y-0 lg:overflow-hidden lg:rounded-app-lg lg:border lg:border-app-line lg:bg-app-surface">
            <div aria-hidden="true" className="hidden gap-4 border-b border-app-line bg-app-surface-muted px-4 py-3 text-xs font-semibold text-app-ink-muted lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,0.8fr)_auto]">
              <span>Artigo</span><span>Categoria</span><span>Situação</span><span className="min-w-36 text-right">Ações</span>
            </div>
            <ul className="min-w-0 space-y-2 lg:divide-y lg:divide-app-line lg:space-y-0">
              {visible.map(article => (
                <li key={article.slug} className="min-w-0">
                  <article className="grid min-w-0 grid-cols-1 gap-2 rounded-app-lg border border-app-line bg-app-surface p-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,0.8fr)_auto] lg:items-center lg:gap-4 lg:rounded-none lg:border-0 lg:px-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="grid size-10 shrink-0 place-items-center rounded-app-md bg-app-brand-soft text-app-brand-ink">
                        <FileText className="size-5" aria-hidden="true" />
                      </div>
                      <h2 className="min-w-0 self-center break-words text-sm leading-snug font-semibold">{article.title}</h2>
                    </div>
                    <p className="min-w-0 break-words pl-[3.25rem] text-xs text-app-ink-muted lg:pl-0">{helpCategories[article.category]}</p>
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 pl-[3.25rem] lg:pl-0">
                      <span className={"rounded-full px-2 py-1 text-xs font-medium " + statusStyles[article.state]}>{labels[article.state]}</span>
                      {article.featured && <span className="inline-flex items-center gap-1 text-xs text-app-brand-ink"><Star className="size-3.5 shrink-0" aria-hidden="true" /> Destaque</span>}
                    </div>
                    <HelpArticleActions article={article} />
                  </article>
                </li>
              ))}
            </ul>
          </div>
        )}
        {visible.length > 0 && <NumberedPagination page={page} pageSize={size} total={filtered.length} count={visible.length} href={pageLink} label="artigos" />}
      </section>
    </AppPage>
  );
}
