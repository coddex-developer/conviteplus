"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmationEffect } from "@/components/confirmation-effect";
import Image from "next/image";
import { ControlButton } from "@/components/ui/controls";
import { Check, Users, CircleHelp, X } from "lucide-react";

const choices = [
  { id: "yes", label: "Confirmar presença", metric: "Confirmados", total: 86, Icon: Check },
  { id: "maybe", label: "Talvez", metric: "Talvez", total: 14, Icon: CircleHelp },
  { id: "no", label: "Não vou", metric: "Não vão", total: 9, Icon: X },
] as const;
type Reply = typeof choices[number]["id"];

export function HomeInteractiveDemo({ previewSrc }: { previewSrc: string }) {
  const [reply,setReply]=useState<Reply|null>(null);
  const [celebration,setCelebration]=useState(0);
  const [progress,setProgress]=useState(0);
  const dashboard=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const element=dashboard.current;
    if(!element)return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer:IntersectionObserver|undefined;
    let frame=0,timer=0,started=false;
    function finish(){
      window.clearTimeout(timer);
      if(frame)window.cancelAnimationFrame(frame);
      setProgress(1);
    }
    function start(){
      if(started)return;
      started=true;
      observer?.disconnect();
      if(reduced.matches){finish();return;}
      timer=window.setTimeout(()=>{
        let began:number|undefined;
        function tick(now:number){
          began??=now;
          const fraction=Math.min(1,(now-began)/3200);
          // Almost linear; ease out gently so the last numbers remain readable.
          setProgress(1-Math.pow(1-fraction,1.35));
          if(fraction<1)frame=window.requestAnimationFrame(tick);
        }
        frame=window.requestAnimationFrame(tick);
      },450);
    }
    function preferenceChanged(){if(reduced.matches&&started)finish();}
    if(reduced.addEventListener)reduced.addEventListener("change",preferenceChanged);
    else reduced.addListener(preferenceChanged);
    if(typeof IntersectionObserver!=="undefined"){
      observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>=.35))start();
      },{threshold:.35});
      observer.observe(element);
    }else{timer=window.setTimeout(start,0);}
    return ()=>{
      observer?.disconnect();
      window.clearTimeout(timer);
      if(frame)window.cancelAnimationFrame(frame);
      if(reduced.removeEventListener)reduced.removeEventListener("change",preferenceChanged);
      else reduced.removeListener(preferenceChanged);
    };
  },[]);
  return <section id="experiencia" className="cp-home-section cps-demo" aria-labelledby="demo-title">
    <div className="cp-home-wrap cps-demo-grid">
      <div className="cps-demo-copy">
        <p className="cp-home-kicker">Experimente agora</p>
        <h2 id="demo-title" className="cp-home-heading">Um toque.<br/><em>Uma confirmação.</em></h2>
        <p className="cp-home-lead">Veja como é simples responder a um convite digital. O organizador acompanha as respostas no painel.</p>
        <p className="cps-demo-caption">Demonstração interativa com números ilustrativos. Nenhum dado é enviado.</p>
      </div>
      <div className="cps-demo-stage">
        {reply==="yes" && <ConfirmationEffect effect="fireworks" color="currentColor" runKey={celebration} scoped/>}
        <div className="cps-demo-invite">
          <Image src={previewSrc} alt="Prévia do modelo de convite de casamento, igual à exibida na galeria" width={280} height={556} sizes="(max-width: 480px) 44vw, 260px" unoptimized className="cps-demo-real-preview"/>
          <div className="cps-demo-response">
            <p>Simule sua resposta</p>
            <div className="cps-demo-options" role="group" aria-label="Resposta de demonstração">
              {choices.map(({id,label,Icon})=><ControlButton type="button" key={id} aria-pressed={reply===id} onClick={()=>{
                setReply(id);
                if(id==="yes") setCelebration(value=>value+1);
              }}><Icon size={14} aria-hidden="true"/>{label}</ControlButton>)}
            </div>
          </div>
        </div>
        <div ref={dashboard} className="cps-demo-dashboard">
          <div className="cps-demo-dashboard-top"><span><Users size={18} aria-hidden="true"/> Painel do organizador</span></div>
          <span className="cps-demo-sample">Respostas ilustrativas</span>
          <div className="cps-demo-metrics">
            {choices.map(({id,metric,total,Icon})=><div key={id} data-reply={id}><span><Icon size={14} aria-hidden="true"/>{metric}</span><strong>{Math.round(total*progress)+(reply===id?1:0)}</strong></div>)}
          </div>
          <p className="cps-demo-feedback" aria-live="polite">{reply===null?"Experimente responder ao convite":reply==="yes"?"Presença confirmada!":reply==="maybe"?"Resposta de dúvida registrada.":"Resposta de ausência registrada."}</p>
          <ControlButton type="button" className="cps-demo-reset" onClick={()=>setReply(null)} disabled={reply===null}>Reiniciar demonstração</ControlButton>
        </div>
      </div>
    </div>
  </section>;
}

