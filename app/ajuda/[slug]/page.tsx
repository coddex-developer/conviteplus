import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { HelpMarkdown } from "@/components/help/help-markdown";
import { HelpFeedback } from "@/components/help/help-feedback";
import { readPublishedArticle, readHelpArticles } from "@/lib/help-content";
import { helpCategories } from "@/lib/help-articles";
import { helpCategory, readingMinutes, relatedHelp } from "@/lib/help-search";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Clock3, ChevronRight, FileText } from "lucide-react";

type Props = {params:Promise<{slug:string}>;searchParams:Promise<{q?:string;categoria?:string;page?:string}>};
async function Article({params,searchParams}:Props){
 await connection();
 const {slug}=await params;
 const article=await readPublishedArticle(slug);
 if(!article)notFound();
 const filters=await searchParams,query=new URLSearchParams(),category=helpCategory(filters.categoria);
 if(typeof filters.q==="string"&&filters.q.trim())query.set("q",filters.q.trim().slice(0,100));
 if(category)query.set("categoria",category);
 if(typeof filters.page==="string"&&/^\d{1,5}$/.test(filters.page))query.set("page",filters.page);
 const related=relatedHelp(await readHelpArticles(),article);
 const back="/ajuda"+(query.size?"?"+query:"");
 return <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
  <BackLink href={back}>{query.size?"Voltar aos resultados":"Central de Ajuda"}</BackLink>
  <article className="min-w-0 space-y-6 rounded-app-xl border border-app-line bg-app-surface p-4 sm:p-8">
   <header className="space-y-3 border-b border-app-line pb-5">
    <nav aria-label="Localização" className="flex flex-wrap items-center gap-1 text-xs text-app-ink-muted"><Link href="/ajuda" className="hover:underline">Ajuda</Link><ChevronRight aria-hidden="true" className="size-3"/><Link href={"/ajuda?categoria="+article.category} className="text-app-brand-ink hover:underline">{helpCategories[article.category]}</Link></nav>
    <h1 className="break-words font-heading text-2xl font-bold tracking-tight sm:text-4xl">{article.title}</h1>
    <p className="text-base leading-7 text-app-ink-muted">{article.summary}</p>
    <div className="flex flex-wrap items-center gap-3 text-xs text-app-ink-muted"><span className="inline-flex items-center gap-1"><Clock3 aria-hidden="true" className="size-4"/>{readingMinutes(article.body)} min de leitura</span>{article.updatedAt&&<span>Atualizado em {new Date(article.updatedAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}</span>}</div>
   </header>
   <HelpMarkdown content={article.body} showContents/>
  </article>
  <HelpFeedback key={article.slug} slug={article.slug}/>
  {related.length>0&&<section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Artigos relacionados</h2><ul className="divide-y divide-app-line overflow-hidden rounded-app-lg border border-app-line bg-app-surface">{related.map(a=><li key={a.slug}><Link href={"/ajuda/"+a.slug+(query.size?"?"+query:"")} className="flex items-center gap-3 p-3 text-sm font-semibold hover:bg-app-surface-muted"><FileText aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink"/><span className="flex-1">{a.title}</span><ChevronRight aria-hidden="true" className="size-4"/></Link></li>)}</ul></section>}
  <section className="space-y-3 rounded-app-lg border border-app-line bg-app-surface p-4"><h2 className="font-semibold">Precisa de mais ajuda?</h2><p className="text-sm text-app-ink-muted">Consulte outros artigos ou abra um chamado pelo seu perfil.</p><div className="flex flex-wrap gap-3 text-sm font-semibold text-app-brand-ink"><Link href="/ajuda" className="underline underline-offset-4">Outros artigos</Link><Link href="/organizador/ajuda" className="underline underline-offset-4">Atendimento do organizador</Link><Link href="/convidado/ajuda" className="underline underline-offset-4">Atendimento do convidado</Link></div></section>
 </div>;
}
export default function Page(props:Props){return <Suspense fallback={<PageSpinner mode="section" label="Carregando artigo"/>}><Article {...props}/></Suspense>;}
