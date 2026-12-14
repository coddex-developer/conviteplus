import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { EmptyState } from "@/components/ui/empty-state";
import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BillingFormPanel } from "@/components/dashboard/billing-forms";
import { HelpArticleForm } from "@/components/dashboard/help-article-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { readHelpArticles } from "@/lib/help-content";
import HelpFeedbackDB from "@/models/HelpFeedbackDB";
import { helpCategories } from "@/lib/help-articles";
import { normalizeHelp,helpCategory } from "@/lib/help-search";
import { PageHeader } from "@/components/ui/page-header";
import { FileText, Star } from "lucide-react";

export default async function Page({searchParams}:{searchParams:Promise<{busca?:string;estado?:string;categoria?:string;page?:string}>}){
 if(!(await hasValidAdminSession()))redirect("/admin/entrar");
 const query=await searchParams;
 const search=typeof query.busca==="string"?query.busca.trim().slice(0,100):"";
 const state=["draft","published","archived"].includes(query.estado??"")?query.estado!:"",category=helpCategory(query.categoria);
 const all=await readHelpArticles(),terms=normalizeHelp(search).split(/\s+/).filter(Boolean);
 const metrics=await HelpFeedbackDB.aggregate<{_id:null;helpful:number;unhelpful:number;noResult:number}>([{$group:{_id:null,helpful:{$sum:"$helpful"},unhelpful:{$sum:"$unhelpful"},noResult:{$sum:"$noResult"}}}]).then(rows=>rows[0]??{helpful:0,unhelpful:0,noResult:0}).catch(()=>null);
 const filtered=all.filter(a=>(!state||a.state===state)&&(!category||a.category===category)&&terms.every(term=>normalizeHelp([a.title,a.summary,a.keywords??"",helpCategories[a.category]].join(" ")).includes(term)));
 const size=12,pages=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(pages,Math.max(1,Number.parseInt(typeof query.page==="string"?query.page:"1",10)||1));
 const labels={draft:"Rascunho",published:"Publicado",archived:"Arquivado"};
 const pageLink=(n:number)=>{const p=new URLSearchParams();if(search)p.set("busca",search);if(state)p.set("estado",state);if(category)p.set("categoria",category);if(n>1)p.set("page",String(n));return "/admin/documentacao"+(p.size?"?"+p:"");};
 return <AppPage as="section" className="space-y-5 p-4 sm:p-7">
  <div className="flex flex-wrap items-baseline justify-between gap-3"><PageHeader eyebrow="Conteúdo" title="Artigos da Central de Ajuda" description="Organize, revise e publique a base de conhecimento."/><Link href="/ajuda" target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4">Ver Central de Ajuda</Link></div>
  <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[{label:"Artigos",value:all.length},{label:"Publicados",value:all.filter(a=>a.state==="published").length},{label:"Rascunhos",value:all.filter(a=>a.state==="draft").length},{label:"Arquivados",value:all.filter(a=>a.state==="archived").length}].map(m=><div key={m.label} className="rounded-app-lg border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">{m.label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{m.value}</p></div>)}</div>
  {metrics&&<section className="grid grid-cols-2 gap-2"><div className="rounded-app-lg border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">Avaliações positivas</p><p className="mt-1 text-xl font-semibold tabular-nums">{metrics.helpful+metrics.unhelpful?Math.round(metrics.helpful/(metrics.helpful+metrics.unhelpful)*100)+"%":"Sem avaliações"}</p><p className="text-xs text-app-ink-muted">{metrics.helpful+metrics.unhelpful} voto(s)</p></div><div className="rounded-app-lg border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">Falta de conteúdo</p><p className="mt-1 text-xl font-semibold tabular-nums">{metrics.noResult}</p><p className="text-xs text-app-ink-muted">Relatos voluntários</p></div></section>}
  <BillingFormPanel title="Novo artigo" floating><HelpArticleForm/></BillingFormPanel>
  <AdminSearchFilters key={search+"|"+state+"|"+category} action="/admin/documentacao" query={search} placeholder="Título, assunto ou palavra-chave" compact filters={[{name:"estado",label:"Estado",value:state,options:Object.entries(labels).map(([value,label])=>({value,label}))},{name:"categoria",label:"Categoria",value:category,options:Object.entries(helpCategories).map(([value,label])=>({value,label}))}]}/>
  <p role="status" className="text-sm text-app-ink-muted">{filtered.length} artigo(s) encontrado(s)</p>
  {!filtered.length?<EmptyState title="Nenhum artigo neste filtro" description="Tente outro assunto ou remova os filtros."/>:<div className="divide-y divide-app-line rounded-app-lg border border-app-line bg-app-surface">{filtered.slice((page-1)*size,page*size).map(a=><article key={a.slug} className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-3 sm:p-4"><div className="flex min-w-0 flex-1 items-start gap-3"><FileText className="mt-1 size-5 shrink-0 text-app-brand-ink" aria-hidden="true"/><div className="min-w-0"><h2 className="break-words text-sm font-semibold">{a.title}</h2><p className="mt-1 text-xs text-app-ink-muted">{helpCategories[a.category]} · {labels[a.state]}{a.featured&&<span className="inline-flex items-center gap-1"> · <Star className="size-3" aria-hidden="true"/> Destaque</span>}</p></div></div><div className="flex items-center gap-2">{a.state==="published"&&<Link href={"/ajuda/"+a.slug} target="_blank" rel="noopener noreferrer" className="text-xs text-app-brand-ink underline">Ver</Link>}<BillingFormPanel title={`Editar ${a.title}`}><HelpArticleForm article={a}/></BillingFormPanel></div></article>)}</div>}
  {pages>1&&<nav aria-label="Páginas de artigos" className="flex items-center justify-between gap-2 text-sm">{page>1?<Link href={pageLink(page-1)} className="rounded-lg border border-app-line px-3 py-2">Anterior</Link>:<span/>}<span>Página {page} de {pages}</span>{page<pages?<Link href={pageLink(page+1)} className="rounded-lg border border-app-line px-3 py-2">Próxima</Link>:<span/>}</nav>}
 </AppPage>;
}
