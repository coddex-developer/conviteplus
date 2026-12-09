
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { helpCategories } from "@/lib/help-articles";
import { readHelpArticles } from "@/lib/help-content";
import { Search } from "lucide-react";
import { AppSurface } from "@/components/ui/app-surfaces";

export const metadata = { title: "Central de Ajuda | ConvitePlus", description: "Encontre orientações para criar convites digitais, gerenciar eventos e acompanhar confirmações de presença." };

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

async function Articles({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string }> }) {
  await connection();
  const { q, categoria } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const category = typeof categoria === "string" && Object.hasOwn(helpCategories, categoria) ? categoria : "";
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const returnQuery = new URLSearchParams();
  if (query) returnQuery.set("q", query); if (category) returnQuery.set("categoria", category);
  const results = (await readHelpArticles()).filter((article) => {
    if (article.state !== "published" || (category && article.category !== category)) return false;
    const content = normalize([article.title, article.summary, article.body].join(" "));
    return terms.every((term) => content.includes(term));
  });

  return <div className="space-y-8">
    <AppSurface as="form" className="grid gap-3 p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
      <Field label="Buscar por assunto" htmlFor="help-query"><Input id="help-query" name="q" type="search" maxLength={100} defaultValue={query} /></Field>
      <Field label="Categoria" htmlFor="help-category"><Select id="help-category" name="categoria" defaultValue={category}>
        <option value="">Todas</option>
        {Object.entries(helpCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select></Field>
      <Button type="submit" className="h-11"><Search aria-hidden="true" />Buscar</Button>
      {(query || category) && <div className="flex items-center justify-between gap-3 text-sm sm:col-span-3"><p role="status">{results.length} artigo(s) encontrado(s).</p><Link href="/ajuda" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Limpar filtros</Link></div>}
    </AppSurface>
    {results.length === 0 && <p className="rounded-[1.5rem] border border-dashed border-app-line-strong bg-app-surface p-8 text-center text-sm text-app-ink-muted">Nenhum artigo encontrado. Experimente outro termo ou categoria.</p>}
    {Object.entries(helpCategories).map(([key, title]) => {
      const articles = results.filter((article) => article.category === key);
      if (!articles.length) return null;
      return <section key={key} className="space-y-4">
        <h2 className="font-heading text-2xl font-semibold">{title}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {articles.map((article) => <li key={article.slug}><Link href={`/ajuda/${article.slug}${returnQuery.size ? "?" + returnQuery.toString() : ""}`}
            className="cp-interactive block h-full rounded-[1.25rem] border border-app-line bg-app-surface p-5 hover:border-app-brand/35 hover:shadow-app-md">
            <span className="font-heading text-lg font-semibold">{article.title}</span>
            <span className="mt-2 block text-sm leading-6 text-app-ink-muted">{article.summary}</span>
          </Link></li>)}
        </ul>
      </section>;
    })}
  </div>;
}

export default function Page({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string }> }) {
  return <section className="space-y-7">
    <header className="cp-enter max-w-2xl">
      <p className="text-xs font-semibold tracking-[0.18em] text-app-brand-ink uppercase">Como podemos ajudar?</p>
      <h1 className="mt-3 font-heading text-4xl font-semibold tracking-tight sm:text-5xl">Central de Ajuda</h1>
      <p className="mt-3 text-base leading-7 text-app-ink-muted">Encontre respostas rápidas sobre convites, confirmações e sua conta.</p>
    </header>
    <Suspense fallback={<PageSpinner mode="section" label="Carregando artigos" />}><Articles searchParams={searchParams} /></Suspense>
  </section>;
}
import { PageSpinner } from "@/components/ui/page-spinner";
