"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {ArrowRight,Check,Send} from "lucide-react";
import {toast} from "sonner";
import {Button,buttonVariants} from "@/components/ui/button";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "@/components/ui/dialog";
import {pendingCoverKey,uploadStoredCover,removeLocalCover} from "@/lib/studio-local-cover";
import {PublicationBanner,PublicationBalance,fetchPublicationQuote,hasPublicationSubscription,type PublicationQuoteResponse} from "@/components/billing/publication-visual";

function PublicationLoadingSkeleton({showEvent=true}:{showEvent?:boolean}){
  return <div role="status" aria-live="polite" aria-label="Consultando saldo e benefícios" className="space-y-3 motion-safe:animate-pulse">
    {showEvent&&<div aria-hidden="true" className="flex min-h-[74px] items-center gap-3 rounded-xl border border-app-line bg-app-surface p-3"><div className="size-12 shrink-0 rounded-lg bg-app-surface-muted"/><div className="h-5 w-2/3 rounded bg-app-surface-muted"/></div>}
    <section aria-hidden="true" className="overflow-hidden rounded-2xl border border-app-line bg-app-surface-muted/60">
      <div className="flex items-center gap-2 border-b border-app-line px-4 py-3"><div className="size-[30px] rounded-full bg-app-surface"/><p className="font-semibold">Créditos de publicação</p></div>
      <div className="divide-y divide-app-line px-4">{["Saldo disponível","Desconto ao publicar","Saldo após publicar"].map(label=><div key={label} className="flex min-h-[52px] items-center justify-between gap-2 py-3"><span className="text-sm text-app-ink-muted">{label}</span><div className="h-6 w-20 shrink-0 rounded bg-app-surface"/></div>)}</div>
      <div className="border-t border-app-line px-4 py-2 text-xs text-app-ink-muted">Saldo de créditos compatíveis com este evento.</div>
    </section>
  </div>;
}
export function PublicationPaywall({eventId,open,onOpenChange,onPublished,prefetch=false,initialEvent,preparedQuote}:{eventId:string;open:boolean;onOpenChange:(open:boolean)=>void;onPublished?:()=>void;prefetch?:boolean;initialEvent?:PublicationQuoteResponse["event"];preparedQuote?:Promise<PublicationQuoteResponse>}){
  const router=useRouter();
  const [data,setData]=useState<PublicationQuoteResponse|null>(null);
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [imageProgress,setImageProgress]=useState<number|null>(null);
  const inFlight=useRef(false);
  const enabled=open||prefetch;
  const loadedAt=useRef(0);
  useEffect(()=>{
    if(!enabled||!eventId)return;
    const controller=new AbortController();let sequence=0;let loadingQuote=false;
    async function load(usePrepared=false){
      if(loadingQuote)return;
      loadingQuote=true;
      const current=++sequence;
      setLoading(true);
      try{const result=await (usePrepared&&preparedQuote?preparedQuote:fetchPublicationQuote(eventId,controller.signal));if(!controller.signal.aborted&&current===sequence){setData(result);loadedAt.current=Date.now();setError("");}}
      catch(cause){if(!controller.signal.aborted&&current===sequence){setData(null);setError(cause instanceof Error?cause.message:"Não foi possível consultar a publicação.");}}
      finally{loadingQuote=false;if(!controller.signal.aborted&&current===sequence)setLoading(false);}
    }
    void load(reload===0);
    function refresh(){if(!inFlight.current)void load();}
    function focus(){if(Date.now()-loadedAt.current>30_000)refresh();}
    window.addEventListener("focus",focus);window.addEventListener("conviteplus:billing-changed",refresh);
    return()=>{controller.abort();window.removeEventListener("focus",focus);window.removeEventListener("conviteplus:billing-changed",refresh);};
  },[eventId,enabled,reload,preparedQuote]);
  useEffect(()=>{if(open&&loadedAt.current&&Date.now()-loadedAt.current>30_000){setLoading(true);setReload(v=>v+1);}},[open]);
  const eventSummary=data?.event??initialEvent;
  const quote=data?.entitlements;
  const monthly=quote&&hasPublicationSubscription(quote);
  const already=quote?.existingPublicationRight===true;
  const canMonthly=quote?.publicationAllowed&&quote.benefitKind==="monthly"&&!already;
  const canCredit=quote?.publicationAllowed&&quote.benefitKind==="package"&&!already&&quote.availableCredits>=quote.publicationCreditCost;
  const insufficient=!!quote&&!monthly&&!already&&quote.availableCredits<quote.publicationCreditCost;
  async function publish(kind:"monthly"|"package"){
    if(inFlight.current||loading||!quote||!(kind==="monthly"?canMonthly:canCredit))return;
    inFlight.current=true;setPending(true);setError("");
    try{
      const image=data?.event?.localCoverPending?await uploadStoredCover(pendingCoverKey(eventId),setImageProgress):undefined;
      const response=await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({published:true,benefitKind:kind,...(kind==="package"?{expectedPublicationCreditCost:quote.publicationCreditCost}:{}),...(image?{image}:{})})});
      const result=await response.json() as {code?:string;message?:string};
      if(response.status===401){router.replace("/entrar");return;}
      if(!response.ok){
        if(result.code==="PUBLICATION_COST_CHANGED"||result.code==="NO_PUBLICATION_CREDITS"){
          try{setData(await fetchPublicationQuote(eventId));loadedAt.current=Date.now();}catch{setData(null);loadedAt.current=0;}
          window.dispatchEvent(new Event("conviteplus:billing-check"));
        }
        throw Error(result.message||"Não foi possível publicar o convite.");
      }
      if(image)void removeLocalCover(pendingCoverKey(eventId)).catch(()=>{});
      setData(null);loadedAt.current=0;
      if(onPublished)onPublished();
      else {onOpenChange(false);router.refresh();}
      toast.success("Convite publicado");
      window.dispatchEvent(new Event("conviteplus:billing-check"));
    }catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível publicar o convite.");}
    finally{inFlight.current=false;setPending(false);setImageProgress(null);}
  }
  return <Dialog open={open} onOpenChange={next=>{if(!pending){onOpenChange(next);}}}>
    <DialogContent showCloseButton={!pending} className="studio-publication-confirm-dialog gap-0 overflow-hidden rounded-[1.75rem] p-0 sm:max-w-lg">
      <PublicationBanner kind={insufficient?"insufficient":"publish"}>{insufficient?"Créditos insuficientes":"Publicação do convite"}</PublicationBanner>
      <div className="space-y-4 overflow-y-auto p-5 sm:p-6">
        <DialogTitle className="font-heading text-xl font-bold">{insufficient?"Seu saldo não é suficiente":already?"Convite já publicado":"Publicar este convite?"}</DialogTitle>
        <DialogDescription>{insufficient?"Adicione créditos para colocar seu convite no ar. Seu evento está salvo.":already?"Atualize seu convite no Studio sem consumir novos créditos.":"Confira o benefício que será utilizado antes de confirmar."}</DialogDescription>
        {eventSummary&&<div className="flex min-h-[74px] min-w-0 items-center gap-3 rounded-xl border border-app-line bg-app-surface p-3">
          {<span aria-hidden="true" className="size-12 shrink-0 rounded-lg bg-app-surface-muted bg-cover bg-center" style={eventSummary.image?{backgroundImage:"url("+JSON.stringify(eventSummary.image)+")"}:undefined}/>}
          <p className="min-w-0 break-words font-semibold">{eventSummary.eventName}</p>
        </div>}
        {loading?<PublicationLoadingSkeleton showEvent={!eventSummary}/>:quote&&!already?<div className="space-y-3">
          {(canCredit||insufficient)&&<PublicationBalance quote={quote} mode={insufficient?"insufficient":"publish"}/>}
          {canMonthly&&<section className="space-y-2 rounded-2xl border border-app-line bg-app-surface-muted p-4"><p className="flex items-center gap-2 font-semibold"><Check className="size-4 text-app-success-ink"/>{quote.subscription?.planName||"Sua assinatura"}</p><p className="text-sm text-app-ink-muted">Uma vaga do plano será utilizada. Nenhum crédito avulso será descontado.</p><p className="text-sm text-app-ink-muted">Eventos ativos: {quote.monthlyUsage.used} / {quote.monthlyUsage.limit??"Ilimitado"}.</p></section>}
          {!canCredit&&!insufficient&&!canMonthly&&<p className="rounded-xl bg-app-surface-muted p-3 text-sm">{quote.message}</p>}
          {data?.event?.localCoverPending&&<p className="text-xs text-app-ink-muted">A foto salva neste navegador será enviada ao publicar. Se adquirir créditos, retorne neste mesmo navegador.</p>}
        </div>:null}
        {imageProgress!==null&&<p role="status" className="text-sm text-app-ink-muted">Enviando foto · {imageProgress}%</p>}
        {error&&<p role="alert" className="rounded-xl bg-app-danger-soft p-3 text-sm text-app-danger-ink">{error}</p>}
        <div className="grid gap-2">
          {loading&&<Button className="min-h-11" disabled aria-busy="true">Consultando benefícios…</Button>}
          {!loading&&canCredit&&<Button className="min-h-11" disabled={pending} onClick={()=>void publish("package")}><Send className="size-4"/>{pending?"Publicando…":"Confirmar publicação"}</Button>}
          {!loading&&canMonthly&&<Button className="min-h-11" disabled={pending} onClick={()=>void publish("monthly")}>{pending?"Publicando…":"Publicar pelo plano"}</Button>}
          {!loading&&insufficient&&<><Link href="/organizador/assinatura/ofertas?tipo=creditos" className={buttonVariants({className:"min-h-11"})}>Adicionar créditos <ArrowRight className="size-4"/></Link><p className="text-xs text-app-ink-muted">Após adquirir créditos, volte a este evento e confirme a publicação.</p></>}
          {!loading&&quote&&!already&&!canMonthly&&!canCredit&&!insufficient&&<Link href="/organizador/assinatura" className={buttonVariants({className:"min-h-11"})}>Ver minha assinatura <ArrowRight className="size-4"/></Link>}
          {!loading&&!quote&&error&&<Button className="min-h-11" onClick={()=>setReload(v=>v+1)}>Tentar novamente</Button>}
          <Button variant="outline" className="min-h-11" disabled={pending} onClick={()=>onOpenChange(false)}>{already?"Entendi":"Agora não"}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
