"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";

export function PublicationToggle({eventId,status,onChanged,heroClassName,onlyUnpublish=false}:{
  eventId:string;status:EffectivePublicationStatus;onChanged?:()=>void;heroClassName?:string;onlyUnpublish?:boolean;
}) {
  const router=useRouter();
  const [confirm,setConfirm]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [paywallOpen,setPaywallOpen]=useState(false);
  const busy=useRef(false);
  async function unpublish(){
    if(busy.current)return;
    busy.current=true;setPending(true);setError("");
    try{
      const response=await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({published:false})});
      if(response.status===401){router.replace("/entrar");return;}
      const result=await response.json().catch(()=>({})) as {message?:string};
      if(!response.ok)throw Error(result.message||"Não foi possível despublicar.");
      toast.success("Convite despublicado");
      setConfirm(false);router.refresh();onChanged?.();
    }catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível despublicar.");}
    finally{busy.current=false;setPending(false);}
  }
  if(status==="archived")return null;
  const isPublished=status==="published";
  return <>
    {isPublished?<Button type="button" variant="outline" className={heroClassName??"min-h-11 gap-2 rounded-xl px-3"} onClick={()=>{setError("");setConfirm(true);}}><EyeOff aria-hidden="true" className="size-4 shrink-0"/>Despublicar</Button>:
      !onlyUnpublish&&<Button type="button" variant={heroClassName?"outline":"default"} className={heroClassName??"min-h-11 gap-2 rounded-xl px-3"} onClick={()=>setPaywallOpen(true)} aria-label={status==="draft"?"Publicar convite":"Republicar convite"}><Send aria-hidden="true" className="size-4 shrink-0"/>{status==="draft"?"Publicar":"Republicar"}</Button>}
    <Dialog open={confirm} onOpenChange={open=>{if(!pending)setConfirm(open);}}>
      <DialogContent showCloseButton={!pending} className="gap-4 rounded-2xl p-5 sm:max-w-sm">
        <DialogTitle className="font-heading text-xl font-bold">Despublicar convite?</DialogTitle>
        <DialogDescription>O link ficará indisponível. Uma nova publicação usa novos créditos, quando avulsa.</DialogDescription>
        <Link href="/ajuda/publicacao-e-creditos" className="text-xs text-app-brand-ink underline underline-offset-2">Saiba mais</Link>
        {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        <div className="grid gap-2">
          <Button type="button" variant="destructive" className="min-h-11" disabled={pending} onClick={()=>void unpublish()}>{pending?"Despublicando…":"Confirmar despublicação"}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={()=>setConfirm(false)}>Cancelar</Button>
        </div>
      </DialogContent>
    </Dialog>
    {!onlyUnpublish&&paywallOpen&&<PublicationPaywall eventId={eventId} open onOpenChange={setPaywallOpen}/>}
  </>;
}
