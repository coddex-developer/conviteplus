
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
  return <article className="cp-enter space-y-5 rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-sm sm:p-8">
    <p className="inline-flex rounded-full bg-app-brand-soft px-3 py-1 text-xs font-semibold text-app-brand-ink">{helpCategories[article.category]}</p>
    <h1 className="font-heading text-3xl font-semibold sm:text-4xl">{article.title}</h1>
    <p className="text-base leading-7 text-app-ink-muted">{article.summary}</p>
    <MarkdownContent content={article.body} />
  </article>;
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <div className="space-y-4">
    <Link href="/ajuda" className="text-sm underline underline-offset-4">Central de Ajuda</Link>
    <Suspense fallback={<PageSpinner mode="section" label="Carregando artigo" />}><Article params={params} /></Suspense>
  </div>;
}
import { PageSpinner } from "@/components/ui/page-spinner";
