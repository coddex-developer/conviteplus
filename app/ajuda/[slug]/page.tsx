
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { readPublishedArticle } from "@/lib/help-content";
import { helpCategories } from "@/lib/help-articles";

async function Article({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const article = await readPublishedArticle(slug);
  if (!article) notFound();
  return <article className="space-y-5 rounded-app-xl border border-app-line bg-app-surface p-5 sm:p-8">
    <p className="text-sm text-app-ink-muted">{helpCategories[article.category]}</p>
    <h1 className="font-heading text-3xl font-semibold">{article.title}</h1>
    <p className="text-app-ink-muted">{article.summary}</p>
    <MarkdownContent content={article.body} />
  </article>;
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <div className="space-y-4">
    <Link href="/ajuda" className="text-sm underline underline-offset-4">Central de Ajuda</Link>
    <Suspense fallback={<p role="status">Carregando artigo…</p>}><Article params={params} /></Suspense>
  </div>;
}
