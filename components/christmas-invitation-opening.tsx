"use client";

import { useEffect, useRef, useState } from "react";
import { InvitationButton } from "@/components/ui/invitation-controls";
import { ChristmasGarland, ChristmasTree } from "@/components/christmas-invitation-art";
import { invitationFontVariables } from "@/lib/invitation-fonts";

function christmasChime() {
  try {
    const Audio=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Audio)return null;
    const context=new Audio();
    void context.resume().catch(()=>{});
    const start=context.currentTime;
    // Original three-note bell-like chime, no external track.
    [1046.5,1318.5,1568].forEach((frequency,i)=>{
      const t=start+i*.12;
      const oscillator=context.createOscillator(), gain=context.createGain();
      oscillator.type="sine";oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.085/(i+1),t+.018);gain.gain.exponentialRampToValueAtTime(.001,t+.67);
      oscillator.connect(gain).connect(context.destination);oscillator.start(t);oscillator.stop(t+.71);
    });
    return context;
  }catch{return null;}
}

export function ChristmasInvitationOpening({title,onReveal,compact=false}:{title:string;onReveal:()=>void;compact?:boolean}){
  const [lit,setLit]=useState(false);
  const [muted,setMuted]=useState(false);
  const started=useRef(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const audio=useRef<AudioContext|null>(null);
  useEffect(()=>()=>{
    if(timer.current!==null)clearTimeout(timer.current);
    const context=audio.current;
    if(context&&context.state!=="closed")void context.close().catch(()=>{});
  },[]);
  function activate(skip=false){
    if(started.current)return;
    started.current=true;
    if(!skip){setLit(true);if(!muted)audio.current=christmasChime();}
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current=setTimeout(onReveal,skip?0:reduced?150:1300);
  }
  return <div className={"cp-opening cp-xmas-opening "+invitationFontVariables+(compact?" cp-opening--compact":"")} data-mode="christmas-star" data-revealing={lit}>
    <div className="cp-xmas-opening-card cp-xmas-art-colors">
      <ChristmasGarland/>
      <p className="cp-xmas-kicker">Uma surpresa de Natal para você</p>
      <h2 className="cp-xmas-question">O que falta na nossa árvore?</h2>
      <p className="cp-xmas-event-name">{title}</p>
      <div className="cp-xmas-stage">
        <ChristmasTree lit={lit}/>
        {!lit&&<InvitationButton type="button" className="cp-xmas-star-target" aria-label="Acender a estrela no topo da árvore" onClick={()=>activate()}><span aria-hidden="true" className="cp-xmas-target-ring"/><span className="cp-xmas-target-hint" aria-hidden="true">Toque aqui</span></InvitationButton>}
        {lit&&<div className="cp-xmas-spark-burst" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{"--spark-x":Math.cos(i*Math.PI/8)*(44+i%3*17)+"px","--spark-y":Math.sin(i*Math.PI/8)*(44+i%3*17)+"px","--spark-delay":i%4*35+"ms"} as React.CSSProperties}>✦</i>)}</div>}
      </div>
      <div className="cp-xmas-opening-footer">
        <p role="status">{lit?"A magia do Natal chegou!":"Toque no topo da árvore para descobrir."}</p>
        <div className="cp-xmas-opening-controls">
          <InvitationButton type="button" className="cp-opening-alternative" aria-label="Revelar com um toque" disabled={lit} onClick={()=>activate(true)}>Pular e abrir convite</InvitationButton>
          <InvitationButton type="button" className="cp-xmas-sound" aria-pressed={muted} onClick={()=>setMuted(v=>!v)}>{muted?"Ativar som":"Silenciar som"}</InvitationButton>
        </div>
      </div>
    </div>
  </div>;
}
