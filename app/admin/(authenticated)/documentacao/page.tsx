
import Link from "next/link";
import { redirect } from "next/navigation";
import { HelpArticleForm } from "@/components/dashboard/help-article-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { readHelpArticles } from "@/lib/help-content";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const articles = await readHelpArticles();
  const labels = { draft: "Rascunho", published: "Publicado", archived: "Arquivado" };
  return <section className="mx-auto max-w-5xl space-y-5 p-4 sm:p-7">
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <h1 className="font-heading text-3xl font-semibold">Artigos da Central de Ajuda</h1>
      <Link href="/ajuda" className="text-sm underline underline-offset-4">Ver Central de Ajuda</Link>
    </div>
    <details className="rounded-app-lg border border-app-line bg-app-surface p-4">
      <summary className="cursor-pointer font-medium">Novo artigo</summary>
      <HelpArticleForm />
    </details>
    {articles.map((article) => <details key={article.slug} className="rounded-app-lg border border-app-line bg-app-surface p-4">
      <summary className="cursor-pointer font-medium">{article.title} <span className="text-sm text-app-ink-muted">· {labels[article.state]}</span></summary>
      <HelpArticleForm article={article} />
    </details>)}
  </section>;
}
