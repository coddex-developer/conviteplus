"use client";

import { useState } from "react";
import { ControlButton } from "@/components/ui/controls";
import { Check, Heart, Users, CalendarDays, MapPin, ArrowUpRight } from "lucide-react";

const choices = [
  { id: "yes", label: "Vou celebrar com vocês!" },
  { id: "no", label: "Não poderei ir" },
] as const;
type Reply = typeof choices[number]["id"];

export function HomeInteractiveDemo() {
  const [reply,setReply]=useState<Reply|null>(null);
  return <section id="experiencia" className="cp-home-section cps-demo" aria-labelledby="demo-title">
    <div className="cp-home-wrap cps-demo-grid">
      <div className="cps-demo-copy">
        <p className="cp-home-kicker">Experimente agora</p>
        <h2 id="demo-title" className="cp-home-heading">Um toque.<br/>Uma confirmação.</h2>
        <p className="cp-home-lead">Veja como é simples responder a um convite digital. Quando o convidado confirma, o organizador acompanha a resposta no painel.</p>
        <p className="cps-demo-caption">Demonstração interativa · Nenhum dado é enviado.</p>
      </div>
      <div className="cps-demo-stage">
        <div className="cps-demo-invite">
          <Heart size={28} aria-hidden="true"/>
          <span>VOCÊ É NOSSO CONVIDADO</span>
          <strong>Um dia<br/>para celebrar.</strong>
          <div className="cps-demo-event"><span><CalendarDays size={15} aria-hidden="true"/> 12 de junho de 2027</span><span><MapPin size={15} aria-hidden="true"/> Local ilustrativo</span></div>
          <p>Você vem?</p>
          <div className="cps-demo-options" role="group" aria-label="Resposta de demonstração">
            {choices.map(choice=><ControlButton type="button" key={choice.id} aria-pressed={reply===choice.id} onClick={()=>setReply(choice.id)}>{choice.label}{reply===choice.id&&<Check size={16} aria-hidden="true"/>}</ControlButton>)}
          </div>
        </div>
        <div className="cps-demo-dashboard">
          <div className="cps-demo-dashboard-top"><span><Users size={18} aria-hidden="true"/> Painel do organizador</span><ArrowUpRight size={17} aria-hidden="true"/></div>
          <div className="cps-demo-metrics">
            <div><span>Confirmados</span><strong>{reply==="yes"?1:0}</strong></div>
            <div><span>Não vão</span><strong>{reply==="no"?1:0}</strong></div>
          </div>
          <p className="cps-demo-feedback" aria-live="polite">{reply===null?"Aguardando sua resposta":reply==="yes"?"Presença confirmada!":"Resposta de ausência registrada."}</p>
          <ControlButton type="button" className="cps-demo-reset" onClick={()=>setReply(null)} disabled={reply===null}>Reiniciar demonstração</ControlButton>
        </div>
      </div>
    </div>
  </section>;
}
