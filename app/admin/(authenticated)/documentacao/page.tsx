import { AppPage } from "@/components/ui/app-surfaces";

import Link from "next/link";
import { redirect } from "next/navigation";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { HelpArticleForm } from "@/components/dashboard/help-article-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { readHelpArticles } from "@/lib/help-content";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const articles = await readHelpArticles();
  const labels = { draft: "Rascunho", published: "Publicado", archived: "Arquivado" };
  return <AppPage as="section" className="space-y-5 p-4 sm:p-7">
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <PageHeader eyebrow="Conteúdo" title="Artigos da Central de Ajuda" description="Crie e mantenha artigos publicados para usuários." />
      <Link href="/ajuda" className="text-sm underline underline-offset-4">Ver Central de Ajuda</Link>
    </div>
    <BillingFormPanel title="Novo artigo" floating><HelpArticleForm /></BillingFormPanel>
    {articles.map((article) => <article key={article.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-app-lg border border-app-line bg-app-surface p-4"><div><h2 className="font-medium">{article.title}</h2><p className="text-sm text-app-ink-muted">{labels[article.state]}</p></div><BillingFormPanel title={`Editar ${article.title}`}><HelpArticleForm article={article} /></BillingFormPanel></article>)}
  </AppPage>;
}
