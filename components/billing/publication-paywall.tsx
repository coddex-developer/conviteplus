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

export function PublicationPaywall({eventId,open,onOpenChange,onPublished,cancelLabel="Agora não"}:{eventId:string;open:boolean;onOpenChange:(open:boolean)=>void;onPublished?:()=>void;cancelLabel?:string}){
  const router=useRouter();
  const [data,setData]=useState<PublicationQuoteResponse|null>(null);
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [imageProgress,setImageProgress]=useState<number|null>(null);
  const inFlight=useRef(false);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();let sequence=0;
    async function load(){
      const current=++sequence;
      setLoading(true);
      try{const result=await fetchPublicationQuote(eventId,controller.signal);if(!controller.signal.aborted&&current===sequence){setData(result);setError("");}}
      catch(cause){if(!controller.signal.aborted&&current===sequence){setData(null);setError(cause instanceof Error?cause.message:"Não foi possível consultar a publicação.");}}
      finally{if(!controller.signal.aborted&&current===sequence)setLoading(false);}
    }
    void load();
    function refresh(){if(!inFlight.current)void load();}
    window.addEventListener("focus",refresh);window.addEventListener("conviteplus:billing-changed",refresh);
    return()=>{controller.abort();window.removeEventListener("focus",refresh);window.removeEventListener("conviteplus:billing-changed",refresh);};
  },[eventId,open,reload]);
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
          try{setData(await fetchPublicationQuote(eventId));}catch{setData(null);}
          window.dispatchEvent(new Event("conviteplus:billing-check"));
        }
        throw Error(result.message||"Não foi possível publicar o convite.");
      }
      if(image)await removeLocalCover(pendingCoverKey(eventId)).catch(()=>{});
      toast.success("Convite publicado");
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      if(onPublished)onPublished();else{onOpenChange(false);router.refresh();}
    }catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível publicar o convite.");}
    finally{inFlight.current=false;setPending(false);setImageProgress(null);}
  }
  return <Dialog open={open} onOpenChange={next=>{if(!pending){if(!next){setData(null);setLoading(true);setError("");}onOpenChange(next);}}}>
    <DialogContent showCloseButton={!pending} className="studio-publication-confirm-dialog gap-0 overflow-hidden rounded-[1.75rem] p-0 sm:max-w-lg">
      <PublicationBanner kind={insufficient?"insufficient":"publish"}>{insufficient?"Créditos insuficientes":"Publicação do convite"}</PublicationBanner>
      <div className="space-y-4 overflow-y-auto p-5 sm:p-6">
        <DialogTitle className="font-heading text-xl font-bold">{insufficient?"Seu saldo não é suficiente":already?"Convite já publicado":"Publicar este convite?"}</DialogTitle>
        <DialogDescription>{insufficient?"Adicione créditos para colocar seu convite no ar. Seu evento está salvo.":already?"Atualize seu convite no Studio sem consumir novos créditos.":"Confira o benefício que será utilizado antes de confirmar."}</DialogDescription>
        {data?.event&&<div className="flex min-w-0 items-center gap-3 rounded-xl border border-app-line bg-app-surface p-3">
          {data.event.image&&<span aria-hidden="true" className="size-12 shrink-0 rounded-lg bg-cover bg-center" style={{backgroundImage:"url("+JSON.stringify(data.event.image)+")"}}/>}
          <p className="min-w-0 break-words font-semibold">{data.event.eventName}</p>
        </div>}
        {loading?<p role="status" className="text-sm text-app-ink-muted">Consultando saldo e benefícios…</p>:quote&&!already?<div className="space-y-3">
          {(canCredit||insufficient)&&<PublicationBalance quote={quote} mode={insufficient?"insufficient":"publish"}/>}
          {canMonthly&&<section className="space-y-2 rounded-2xl border border-app-line bg-app-surface-muted p-4"><p className="flex items-center gap-2 font-semibold"><Check className="size-4 text-app-success-ink"/>{quote.subscription?.planName||"Sua assinatura"}</p><p className="text-sm text-app-ink-muted">Uma vaga do plano será utilizada. Nenhum crédito avulso será descontado.</p><p className="text-sm text-app-ink-muted">Eventos ativos: {quote.monthlyUsage.used} / {quote.monthlyUsage.limit??"Ilimitado"}.</p></section>}
          {!canCredit&&!insufficient&&!canMonthly&&<p className="rounded-xl bg-app-surface-muted p-3 text-sm">{quote.message}</p>}
          {data?.event?.localCoverPending&&<p className="text-xs text-app-ink-muted">A foto salva neste navegador será enviada ao publicar. Se adquirir créditos, retorne neste mesmo navegador.</p>}
        </div>:null}
        {imageProgress!==null&&<p role="status" className="text-sm text-app-ink-muted">Enviando foto · {imageProgress}%</p>}
        {error&&<p role="alert" className="rounded-xl bg-app-danger-soft p-3 text-sm text-app-danger-ink">{error}</p>}
        <div className="grid gap-2">
          {!loading&&canCredit&&<p className="text-xs text-app-ink-muted">Os créditos serão descontados ao concluir a publicação.</p>}
          {!loading&&canCredit&&<Button className="min-h-11" disabled={pending} onClick={()=>void publish("package")}><Send className="size-4"/>{pending?"Publicando…":"Confirmar publicação"}</Button>}
          {!loading&&canMonthly&&<Button className="min-h-11" disabled={pending} onClick={()=>void publish("monthly")}>{pending?"Publicando…":"Publicar pelo plano"}</Button>}
          {!loading&&insufficient&&<><Link href="/organizador/assinatura/ofertas?tipo=creditos" className={buttonVariants({className:"min-h-11"})}>Adicionar créditos <ArrowRight className="size-4"/></Link><p className="text-xs text-app-ink-muted">Após adquirir créditos, volte a este evento e confirme a publicação.</p></>}
          {!loading&&quote&&!already&&!canMonthly&&!canCredit&&!insufficient&&<Link href="/organizador/assinatura" className={buttonVariants({className:"min-h-11"})}>Ver minha assinatura <ArrowRight className="size-4"/></Link>}
          {!loading&&!quote&&error&&<Button className="min-h-11" onClick={()=>setReload(v=>v+1)}>Tentar novamente</Button>}
          <Button variant="outline" className="min-h-11" disabled={pending} onClick={()=>{setData(null);setLoading(true);setError("");onOpenChange(false);}}>{already?"Entendi":cancelLabel}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
