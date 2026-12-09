
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { readPublishedArticle } from "@/lib/help-content";
import { helpCategories } from "@/lib/help-articles";
import { AppSurface } from "@/components/ui/app-surfaces";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; categoria?: string }> };
async function Article({ params, searchParams }: Props) {
  await connection();
  const { slug } = await params;
  const article = await readPublishedArticle(slug);
  if (!article) notFound();
  const filters = await searchParams, query = new URLSearchParams();
  if (typeof filters.q === "string" && filters.q.trim()) query.set("q", filters.q.trim().slice(0, 100));
  if (typeof filters.categoria === "string" && Object.hasOwn(helpCategories, filters.categoria)) query.set("categoria", filters.categoria);
  return <div className="space-y-4"><Link href={"/ajuda" + (query.size ? "?" + query.toString() : "")} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">{query.size ? "Voltar aos resultados da ajuda" : "Central de Ajuda"}</Link><AppSurface as="article" className="space-y-5 p-5 sm:p-8">
    <p className="inline-flex rounded-full bg-app-brand-soft px-3 py-1 text-xs font-semibold text-app-brand-ink">{helpCategories[article.category]}</p>
    <h1 className="font-heading text-3xl font-semibold sm:text-4xl">{article.title}</h1>
    <p className="text-base leading-7 text-app-ink-muted">{article.summary}</p>
    <MarkdownContent content={article.body} />
  </AppSurface></div>;
}

export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner mode="section" label="Carregando artigo" />}><Article {...props} /></Suspense>;
}
