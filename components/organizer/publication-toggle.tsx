"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import { PublicationBanner, PublicationBalance, fetchPublicationQuote, hasPublicationSubscription, type PublicationQuote, type PublicationQuoteResponse } from "@/components/billing/publication-visual";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";

export function PublicationToggle({eventId,status,onChanged,heroClassName,onlyUnpublish=false,eventSummary}:{
  eventId:string;status:EffectivePublicationStatus;onChanged?:()=>void;heroClassName?:string;onlyUnpublish?:boolean;eventSummary?:PublicationQuoteResponse["event"];
}) {
  const router=useRouter();
  const [phase,setPhase]=useState<"closed"|"confirm"|"done">("closed");
  const [quote,setQuote]=useState<PublicationQuote|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [attempt,setAttempt]=useState(0);
  const [paywallOpen,setPaywallOpen]=useState(false);
  const busy=useRef(false);
  useEffect(()=>{
    if(phase!=="confirm")return;
    const controller=new AbortController();
    void fetchPublicationQuote(eventId,controller.signal).then(data=>{
      if(!controller.signal.aborted)setQuote(data.entitlements);
    }).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:"Não foi possível consultar o saldo.");});
    return()=>controller.abort();
  },[phase,eventId,attempt]);
  async function unpublish(){
    if(busy.current||!quote)return;
    busy.current=true;setPending(true);setError("");
    try{
      const response=await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({published:false})});
      if(response.status===401){router.replace("/entrar");return;}
      const result=await response.json().catch(()=>({})) as {message?:string};
      if(!response.ok)throw Error(result.message||"Não foi possível despublicar.");
      setPhase("done");
      router.refresh();onChanged?.();
      void fetchPublicationQuote(eventId).then(data=>setQuote(data.entitlements)).catch(()=>{});
    }catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível despublicar.");}
    finally{busy.current=false;setPending(false);}
  }
  if(status==="archived")return null;
  const isPublished=status==="published";
  return <>
    {isPublished?<Button type="button" variant="outline" className="min-h-12 gap-2 rounded-xl px-3" onClick={()=>{setQuote(null);setError("");setPhase("confirm");}}><EyeOff aria-hidden="true" className="size-4 text-primary"/>Despublicar</Button>:
      !onlyUnpublish&&<Button type="button" variant={heroClassName?"outline":"default"} className={heroClassName??"min-h-12 gap-2 rounded-xl px-3"} onClick={()=>setPaywallOpen(true)} aria-label="Publicar convite"><Send aria-hidden="true" className="size-4 shrink-0"/><span>Publicar<span className={heroClassName?" hidden sm:inline":""}> convite</span></span></Button>}
    <Dialog open={phase!=="closed"} onOpenChange={open=>{if(!open&&!pending)setPhase("closed");}}>
      <DialogContent showCloseButton={!pending} className="studio-publication-confirm-dialog gap-0 overflow-hidden rounded-[1.75rem] p-0 sm:max-w-lg">
        <PublicationBanner kind={phase==="done"?"paused":"pause"}>{phase==="done"?"Publicação encerrada":"Atenção à republicação"}</PublicationBanner>
        <div className="space-y-4 overflow-y-auto p-5 sm:p-6">
          <DialogTitle className="font-heading text-xl font-bold">{phase==="done"?"Convite despublicado":"Despublicar este convite?"}</DialogTitle>
          <DialogDescription>{phase==="done"?"Seu convite está fora do ar. O mesmo link, as respostas e os presentes foram preservados.":"O link ficará indisponível para os convidados. Suas respostas e presentes serão preservados."}</DialogDescription>
          {quote?<><PublicationBalance quote={quote} mode="pause"/><p className="text-sm leading-relaxed text-app-ink-muted">Despublicar não devolve nem desconta créditos. {hasPublicationSubscription(quote)?"Ao voltar a publicar, poderá utilizar uma vaga da assinatura, conforme seus limites. Se publicar com créditos avulsos, haverá novo consumo.":"Ao publicar novamente, será cobrado o custo vigente de uma nova publicação, mesmo que o convite seja o mesmo."} Atualizar um convite que continua publicado no Studio é gratuito.</p></>:!error&&<p role="status" className="text-sm text-app-ink-muted">Consultando o saldo e o custo de publicação…</p>}
          {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
          <div className="grid gap-2">
            {phase==="done"?<Button className="min-h-11" onClick={()=>setPhase("closed")}>Entendi</Button>:<>
              {!quote&&error?<Button className="min-h-11" onClick={()=>{setError("");setAttempt(v=>v+1);}}>Tentar novamente</Button>:<Button type="button" variant="destructive" className="min-h-11" disabled={pending||!quote} onClick={()=>void unpublish()}>{pending?"Despublicando…":"Confirmar despublicação"}</Button>}
              <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={()=>setPhase("closed")}>Manter convite publicado</Button>
            </>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
    {!onlyUnpublish&&!isPublished&&<PublicationPaywall key={eventId} eventId={eventId} open={paywallOpen} onOpenChange={setPaywallOpen} prefetch initialEvent={eventSummary} onPublished={()=>{setPaywallOpen(false);router.refresh();onChanged?.();}}/>}
  </>;
}
