
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { helpCategories } from "@/lib/help-articles";
import { readHelpArticles } from "@/lib/help-content";

export const metadata = { title: "Central de Ajuda | ConvitePlus" };

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

async function Articles({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string }> }) {
  await connection();
  const { q, categoria } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const category = typeof categoria === "string" && Object.hasOwn(helpCategories, categoria) ? categoria : "";
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const results = (await readHelpArticles()).filter((article) => {
    if (article.state !== "published" || (category && article.category !== category)) return false;
    const content = normalize([article.title, article.summary, article.body].join(" "));
    return terms.every((term) => content.includes(term));
  });

  return <div className="space-y-6">
    <form className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
      <Field label="Buscar por assunto" htmlFor="help-query"><Input id="help-query" name="q" type="search" maxLength={100} defaultValue={query} /></Field>
      <Field label="Categoria" htmlFor="help-category"><Select id="help-category" name="categoria" defaultValue={category}>
        <option value="">Todas</option>
        {Object.entries(helpCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select></Field>
      <Button type="submit">Buscar</Button>
    </form>
    {results.length === 0 && <p className="text-sm text-app-ink-muted">Nenhum artigo encontrado. Experimente outro termo ou categoria.</p>}
    {Object.entries(helpCategories).map(([key, title]) => {
      const articles = results.filter((article) => article.category === key);
      if (!articles.length) return null;
      return <section key={key} className="space-y-3">
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {articles.map((article) => <li key={article.slug}><Link href={`/ajuda/${article.slug}`}
            className="block h-full rounded-app-lg border border-app-line bg-app-surface p-4 hover:bg-app-surface-muted">
            <span className="font-medium">{article.title}</span>
            <span className="mt-1 block text-sm text-app-ink-muted">{article.summary}</span>
          </Link></li>)}
        </ul>
      </section>;
    })}
  </div>;
}

export default function Page({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string }> }) {
  return <section className="space-y-6">
    <h1 className="font-heading text-3xl font-semibold">Central de Ajuda</h1>
    <Suspense fallback={<p role="status">Carregando artigos…</p>}><Articles searchParams={searchParams} /></Suspense>
  </section>;
}
