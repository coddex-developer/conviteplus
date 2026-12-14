"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {ArrowRight,Check,LoaderCircle,Send} from "lucide-react";
import {toast} from "sonner";
import {Button,buttonVariants} from "@/components/ui/button";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "@/components/ui/dialog";
import {pendingCoverKey,uploadStoredCover,removeLocalCover} from "@/lib/studio-local-cover";
import {PublicationBanner,PublicationBalance,PublicationQuoteSkeleton,fetchPublicationQuote,hasPublicationSubscription,canPublishWithMonthlyPlan,monthlyPublicationMessage,type PublicationQuoteResponse} from "@/components/billing/publication-visual";

export function PublicationPaywall({eventId,open,onOpenChange,onPublished,cancelLabel="Agora não",initialQuote=null}:{eventId:string;open:boolean;onOpenChange:(open:boolean)=>void;onPublished?:()=>void;cancelLabel?:string;initialQuote?:PublicationQuoteResponse|null}){
  const router=useRouter();
  const [data,setData]=useState<PublicationQuoteResponse|null>(initialQuote);
  const [loading,setLoading]=useState(!initialQuote);
  const [pending,setPending]=useState(false);
  const [completed,setCompleted]=useState(false);
  const [navigationSlow,setNavigationSlow]=useState(false);
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [imageProgress,setImageProgress]=useState<number|null>(null);
  const inFlight=useRef(false);
  const succeeded=useRef(false);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    let controller:AbortController|undefined;
    let running=false, refreshQueued=false;
    async function load(){
      if(!active||inFlight.current||succeeded.current)return;
      if(running){refreshQueued=true;return;}
      running=true;
      controller=new AbortController();
      const request=controller;
      const timeout=window.setTimeout(()=>request.abort(),15000);
      setLoading(true);setError("");
      try{
        const result=await fetchPublicationQuote(eventId,request.signal);
        if(active&&!request.signal.aborted&&!succeeded.current)setData(result);
      }catch{
        if(active&&!succeeded.current){
          setData(null);
          setError(request.signal.aborted?"A consulta demorou mais que o esperado. Tente novamente.":"Não foi possível consultar a publicação. Confira sua conexão e tente novamente.");
        }
      }finally{
        window.clearTimeout(timeout);
        running=false;
        if(active&&!succeeded.current){
          setLoading(false);
          if(refreshQueued){refreshQueued=false;void load();}
        }
      }
    }
    if(!initialQuote||reload>0)void load();
    // Refresh on a real billing change, not every focus movement in the modal.
    function refresh(){if(!inFlight.current&&!succeeded.current)void load();}
    window.addEventListener("conviteplus:billing-changed",refresh);
    return()=>{active=false;controller?.abort();window.removeEventListener("conviteplus:billing-changed",refresh);};
  },[eventId,open,reload,initialQuote]);
  const quote=data?.entitlements;
  const monthly=quote&&hasPublicationSubscription(quote);
  const already=quote?.existingPublicationRight===true;
  const canMonthly=Boolean(quote&&canPublishWithMonthlyPlan(quote));
  const canCredit=quote?.publicationAllowed&&quote.benefitKind==="package"&&!monthly&&!already&&quote.availableCredits>=quote.publicationCreditCost;
  const insufficient=!!quote&&!monthly&&!already&&quote.availableCredits<quote.publicationCreditCost;
  useEffect(()=>{
    if(!completed||!onPublished)return;
    const timer=window.setTimeout(()=>setNavigationSlow(true),6000);
    return()=>window.clearTimeout(timer);
  },[completed,onPublished]);
  function finishPublication(image?:string){
    succeeded.current=true;setCompleted(true);
    if(image)void removeLocalCover(pendingCoverKey(eventId)).catch(()=>{});
    toast.success("Convite publicado");
    if(onPublished){
      onPublished();
    }else{
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      onOpenChange(false);router.refresh();
    }
  }
  async function publish(kind:"monthly"|"package"){
    if(inFlight.current||succeeded.current||loading||!quote||!(kind==="monthly"?canMonthly:canCredit))return;
    inFlight.current=true;setPending(true);setError("");
    let image:string|undefined;
    let awaitingConfirmation=false;
    try{
      if(data?.event?.localCoverPending){
        setImageProgress(0);
        image=await uploadStoredCover(pendingCoverKey(eventId),setImageProgress);
        setImageProgress(null);
      }
      awaitingConfirmation=true;
      const response=await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({published:true,benefitKind:kind,...(kind==="package"?{expectedPublicationCreditCost:quote.publicationCreditCost}:{}),...(image?{image}:{})})});
      if(response.status===401){router.replace("/entrar");return;}
      const result=await response.json() as {code?:string;message?:string;issues?:{message?:string}[];event?:{published?:boolean}};
      if(!response.ok){
        if(response.status<500)awaitingConfirmation=false;
        if(result.code==="PUBLICATION_COST_CHANGED"||result.code==="NO_PUBLICATION_CREDITS"){
          try{setData(await fetchPublicationQuote(eventId));}catch{setData(null);}
          window.dispatchEvent(new Event("conviteplus:billing-check"));
        }
        throw Error(result.issues?.[0]?.message||result.message||"Não foi possível publicar o convite.");
      }
      if(result.event?.published!==true)throw Error("Não foi possível confirmar a publicação.");
      awaitingConfirmation=false;
      // Keep the confirmation locked while the next route loads.
      finishPublication(image);
    }catch(cause){
      if(succeeded.current)return;
      if(awaitingConfirmation){
        // The server may have committed even when its response was lost.
        // Consult the authoritative event and balance before allowing another attempt.
        const controller=new AbortController();
        const timeout=window.setTimeout(()=>controller.abort(),15000);
        try{
          const latest=await fetchPublicationQuote(eventId,controller.signal);
          if(latest.event?.published===true){finishPublication(image);return;}
          if(typeof latest.event?.published!=="boolean")throw Error("Estado da publicação indisponível.");
          setData(latest);
          setError("A publicação não foi confirmada. Seu rascunho continua salvo. Confira o saldo atualizado e tente novamente.");
        }catch{
          setData(null);
          setError("Não foi possível verificar se o convite foi publicado. Consulte o estado e o saldo antes de tentar novamente.");
        }finally{window.clearTimeout(timeout);window.dispatchEvent(new Event("conviteplus:billing-check"));}
      }else{
        const message=cause instanceof Error?cause.message:"";
        const generic=cause instanceof TypeError||/^(Load failed|Failed to fetch|NetworkError|The operation was aborted)/i.test(message);
        setError(!message||generic?"Não foi possível preparar ou enviar a foto. Volte à edição para conferir a imagem ou tente novamente.":message);
      }
    }
    finally{inFlight.current=false;setPending(false);setImageProgress(null);}
  }
  function close(){
    if(inFlight.current||pending||completed)return;
    setData(null);setLoading(true);setError("");setNavigationSlow(false);onOpenChange(false);
  }
  return <Dialog open={open} onOpenChange={next=>{if(!next)close();else if(!pending&&!completed)onOpenChange(true);}}>
    <DialogContent showCloseButton={!pending&&!completed} className="studio-publication-confirm-dialog cp-publication-flow gap-0 overflow-hidden rounded-[1.75rem] p-0 sm:max-w-lg">
      <PublicationBanner compact kind={completed?"paused":insufficient?"insufficient":"publish"}>{completed?"Publicação concluída":insufficient?"Créditos insuficientes":"Publicação do convite"}</PublicationBanner>
      {completed?<div className="space-y-4 p-5 text-center sm:p-6">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-app-success-soft text-app-success-ink"><Check aria-hidden="true" className="size-6"/></div>
        <DialogTitle className="font-heading text-xl font-bold">Convite publicado!</DialogTitle>
        <DialogDescription>Seu convite está no ar. Abrindo a página do evento.</DialogDescription>
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-app-ink-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none"/>Carregando evento…</p>
        {navigationSlow&&<Link href={`/organizador/eventos/${encodeURIComponent(eventId)}`} className={buttonVariants({className:"min-h-11 w-full"})}>Abrir evento</Link>}
      </div>:<>
      <div className="cp-publication-scroll min-h-0 space-y-3 overflow-y-auto p-4 sm:space-y-4 sm:p-6" aria-busy={loading||pending}>
        <DialogTitle className="font-heading text-xl font-bold">{insufficient?"Seu saldo não é suficiente":already?"Convite já publicado":"Publicar este convite?"}</DialogTitle>
        <DialogDescription>{insufficient?"Adicione créditos para colocar seu convite no ar. Seu evento está salvo.":already?"Atualize seu convite no Estúdio.":"Confira o benefício que será utilizado antes de confirmar."}</DialogDescription>
        {data?.event&&<div className="flex min-w-0 items-center gap-3 rounded-xl border border-app-line bg-app-surface p-3">
          {data.event.image&&<span aria-hidden="true" className="size-12 shrink-0 rounded-lg bg-cover bg-center" style={{backgroundImage:"url("+JSON.stringify(data.event.image)+")"}}/>}
          <p className="min-w-0 break-words font-semibold">{data.event.eventName}</p>
        </div>}
        {loading&&!data?<PublicationQuoteSkeleton/>:quote&&!already?<div className="space-y-3">
          {(canCredit||insufficient)&&<PublicationBalance quote={quote} mode={insufficient?"insufficient":"publish"}/>}
          {canMonthly&&<section className="space-y-2 rounded-2xl border border-app-line bg-app-surface-muted p-4"><p className="flex items-center gap-2 font-semibold"><Check className="size-4 text-app-success-ink"/>{quote.subscription?.planName||"Sua assinatura"}</p><p className="text-sm text-app-ink-muted">Uma vaga do plano será utilizada.</p><p className="text-sm text-app-ink-muted">Eventos ativos: {quote.monthlyUsage.used} / {quote.monthlyUsage.limit??"Ilimitado"}.</p></section>}
          {!canCredit&&!insufficient&&!canMonthly&&<p className="rounded-xl bg-app-surface-muted p-3 text-sm">{monthly?monthlyPublicationMessage(quote):quote.message}</p>}
          {data?.event?.localCoverPending&&<p className="text-xs text-app-ink-muted">A foto salva neste navegador será enviada ao publicar. Continue usando este navegador.</p>}
        </div>:null}
        {loading&&data&&<p role="status" className="flex items-center gap-2 text-xs text-app-ink-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none"/>Atualizando benefícios…</p>}
        {imageProgress!==null&&<p role="status" className="text-sm text-app-ink-muted">Enviando foto · {imageProgress}%</p>}
        {error&&<p role="alert" className="rounded-xl bg-app-danger-soft p-3 text-sm text-app-danger-ink">{error}</p>}
      </div>
      <div className="cp-publication-actions grid shrink-0 gap-2 border-t border-app-line bg-app-surface px-4 py-3 sm:px-6 sm:py-4">
        {!loading&&canCredit&&<p className="text-xs text-app-ink-muted">Os créditos serão descontados ao concluir a publicação.</p>}
        {loading&&!data&&<div aria-hidden="true" className="h-11 animate-pulse rounded-full bg-app-line/70 motion-reduce:animate-none"/>}
        {canCredit&&<Button className="min-h-11" disabled={pending||loading} onClick={()=>void publish("package")}>{pending?<LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none"/>:<Send aria-hidden="true" className="size-4"/>}{pending?"Publicando…":"Confirmar publicação"}</Button>}
        {canMonthly&&<Button className="min-h-11" disabled={pending||loading} onClick={()=>void publish("monthly")}>{pending&&<LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none"/>}{pending?"Publicando…":"Publicar convite"}</Button>}
        {!loading&&insufficient&&<><Link href="/organizador/assinatura/ofertas?tipo=creditos" className={buttonVariants({className:"min-h-11"})}>Adicionar créditos <ArrowRight className="size-4"/></Link><p className="text-xs text-app-ink-muted">Após adquirir créditos, volte a este evento e confirme a publicação.</p></>}
        {!loading&&quote&&!already&&!canMonthly&&!canCredit&&!insufficient&&<Link href="/organizador/assinatura" className={buttonVariants({className:"min-h-11"})}>Ver minha assinatura <ArrowRight className="size-4"/></Link>}
        {!loading&&!quote&&error&&<Button className="min-h-11" onClick={()=>setReload(v=>v+1)}>Tentar novamente</Button>}
        <Button variant="outline" className="min-h-11" disabled={pending} onClick={close}>{already?"Entendi":cancelLabel}</Button>
      </div>
      </>}
    </DialogContent>
  </Dialog>;
}
