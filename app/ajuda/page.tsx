import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { helpCategories, type HelpArticle } from "@/lib/help-articles";
import { readHelpArticles } from "@/lib/help-content";
import { helpCategory, searchHelp } from "@/lib/help-search";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { PageSpinner } from "@/components/ui/page-spinner";
import { CalendarDays, Palette, Send, UsersRound, Wallet, ShieldCheck, Smartphone, CircleHelp, Wrench, ChevronRight, FileText, LifeBuoy } from "lucide-react";
import { BrandName } from "@/components/brand-logo";
import { HelpFeedback } from "@/components/help/help-feedback";

export const metadata = {title:"Central de Ajuda",description:"Encontre orientações sobre convites digitais, eventos e sua conta."};
const icons={organizadores:CalendarDays,estudio:Palette,publicacao:Send,convidados:UsersRound,financeiro:Wallet,conta:ShieldCheck,aplicativo:Smartphone,problemas:Wrench,perguntas:CircleHelp};
type Filters={q?:string;categoria?:string;page?:string};
function articleLink(slug:string,query:string,category:string,page=1){
 const p=new URLSearchParams();if(query)p.set("q",query);if(category)p.set("categoria",category);if(page>1)p.set("page",String(page));
 return "/ajuda/"+slug+(p.size?"?"+p:"");
}
function resultLink(query:string,category:string,page=1){
 const p=new URLSearchParams();if(query)p.set("q",query);if(category)p.set("categoria",category);if(page>1)p.set("page",String(page));
 return "/ajuda"+(p.size?"?"+p:"");
}
function ArticleRows({articles,query,category,page=1}:{articles:HelpArticle[];query:string;category:string;page?:number}){
 return <ul className="divide-y divide-app-line overflow-hidden rounded-app-xl border border-app-line bg-app-surface">{articles.map(a=><li key={a.slug}><Link href={articleLink(a.slug,query,category,page)} className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-app-brand"><FileText aria-hidden="true" className="size-5 shrink-0 text-app-brand-ink"/><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-semibold sm:text-base">{a.title}</h3><p className="mt-1 text-sm leading-5 text-app-ink-muted">{a.summary}</p></div><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></Link></li>)}</ul>;
}
async function Articles({searchParams}:{searchParams:Promise<Filters>}){
 await connection();
 const {q,categoria,page:rawPage}=await searchParams;
 const query=typeof q==="string"?q.trim().slice(0,100):"",category=helpCategory(categoria);
 const published=searchHelp(await readHelpArticles(),"");
 const filtered=searchHelp(published,query,category);
 const size=12,pages=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(pages,Math.max(1,Number.parseInt(typeof rawPage==="string"?rawPage:"1",10)||1));
 const active=Boolean(query||category);
 const recommended=published.filter(a=>a.featured).slice(0,8);
 return <div className="space-y-6 sm:space-y-8">
  <AdminSearchFilters key={query+"|"+category} action="/ajuda" queryName="q" compact query={query} placeholder="Pesquisar assunto..." filters={[{name:"categoria",label:"Categoria",value:category,options:Object.entries(helpCategories).map(([value,label])=>({value,label}))}]}/>
  {!active?<><section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Explore por assunto</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:gap-3">{Object.entries(helpCategories).map(([key,label])=>{const Icon=icons[key as keyof typeof icons];const count=published.filter(a=>a.category===key).length;if(!count)return null;return <Link key={key} href={resultLink("",key)} className="flex min-w-0 items-start gap-2 rounded-app-lg border border-app-line bg-app-surface p-3 transition hover:border-app-brand/40 sm:items-center sm:gap-3 sm:p-4"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-app-brand-soft text-app-brand-ink"><Icon aria-hidden="true" className="size-5"/></span><span className="min-w-0"><strong className="block break-words text-xs sm:text-sm">{label}</strong><small className="text-xs text-app-ink-muted">{count} artigo(s)</small></span></Link>;})}</div></section>{recommended.length>0&&<section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Artigos recomendados</h2><ArticleRows articles={recommended} query="" category=""/></section>}<section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Todos os artigos</h2><ArticleRows articles={filtered.slice((page-1)*size,page*size)} query="" category="" page={page}/></section></>:<section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-xl font-semibold">{category?helpCategories[category]:"Resultados da pesquisa"}</h2><Link href="/ajuda" className="text-sm font-semibold text-app-brand-ink underline underline-offset-4">Limpar pesquisa</Link></div><p role="status" className="text-sm text-app-ink-muted">{filtered.length} artigo(s) encontrado(s)</p>{filtered.length?<ArticleRows articles={filtered.slice((page-1)*size,page*size)} query={query} category={category} page={page}/>:<div className="rounded-app-xl border border-dashed border-app-line bg-app-surface p-5 text-center"><p className="font-semibold">Nenhum artigo encontrado</p><p className="mt-2 text-sm text-app-ink-muted">Tente um termo mais curto, outra categoria ou o atendimento abaixo.</p></div>}</section>}
  {active&&filtered.length===0&&<HelpFeedback key="no-result" slug="search" noResult/>}
  {pages>1&&<nav aria-label="Páginas de artigos" className="flex items-center justify-between gap-2 text-sm">{page>1?<Link className="rounded-lg border border-app-line px-3 py-2" href={resultLink(query,category,page-1)}>Anterior</Link>:<span/>}<span className="text-app-ink-muted">Página {page} de {pages}</span>{page<pages?<Link className="rounded-lg border border-app-line px-3 py-2" href={resultLink(query,category,page+1)}>Próxima</Link>:<span/>}</nav>}
  <aside className="rounded-app-xl border border-app-line bg-app-surface p-4 sm:p-5"><div className="flex items-center gap-3"><LifeBuoy className="size-6 shrink-0 text-app-brand-ink" aria-hidden="true"/><div><h2 className="font-semibold">Não encontrou sua resposta?</h2><p className="text-sm text-app-ink-muted">Fale com o atendimento pelo seu perfil.</p></div></div><div className="mt-3 flex flex-wrap gap-2"><Link className="rounded-lg border border-app-line px-3 py-2 text-sm font-semibold" href="/organizador/ajuda">Sou organizador</Link><Link className="rounded-lg border border-app-line px-3 py-2 text-sm font-semibold" href="/convidado/ajuda">Sou convidado</Link></div></aside>
 </div>;
}
export default function Page({searchParams}:{searchParams:Promise<Filters>}){
 return <section className="space-y-5 sm:space-y-8"><header className="mx-auto max-w-2xl text-center"><p className="text-xs font-semibold uppercase tracking-widest text-app-brand-ink">Como podemos ajudar?</p><h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-5xl">Central de Ajuda</h1><p className="mt-2 text-sm leading-6 text-app-ink-muted sm:text-base">Aprenda a usar o <BrandName/> e encontre respostas sobre sua conta e seus eventos.</p></header><Suspense fallback={<PageSpinner mode="section" label="Carregando artigos"/>}><Articles searchParams={searchParams}/></Suspense></section>;
}
