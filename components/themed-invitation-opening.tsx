"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { InvitationButton } from "@/components/ui/invitation-controls";
import { BotecoCan, BotecoStrokes, PumpkinShape, SplitPumpkin } from "@/components/invitation-theme-art";
import { pumpkinPosition, sliceHitsTarget, type Point } from "@/lib/invitation-gesture";
import { themedInvitationFonts } from "@/lib/themed-invitation-fonts";

const targetCount = 3;

/** Original synthesized sound; never autoplays or depends on third-party audio. */
function playOpeningSound(can: boolean) {
  try {
    const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    const context = new Audio();
    void context.resume().catch(()=>{});
    const now = context.currentTime;
    const duration = can ? .67 : .17;
    const buffer = context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i]=(Math.random()*2-1)*(1-i/data.length);
    const noise=context.createBufferSource(); noise.buffer=buffer;
    const filter=context.createBiquadFilter(); filter.type="bandpass"; filter.frequency.value=can?2800:1600; filter.Q.value=.65;
    const gain=context.createGain(); gain.gain.setValueAtTime(.18,now); gain.gain.exponentialRampToValueAtTime(.001,now+duration);
    noise.connect(filter).connect(gain).connect(context.destination);
    const click=context.createOscillator(); const level=context.createGain();
    click.type="triangle"; click.frequency.setValueAtTime(can?1400:720,now); click.frequency.exponentialRampToValueAtTime(130,now+.065);
    level.gain.setValueAtTime(.12,now); level.gain.exponentialRampToValueAtTime(.001,now+.085);
    click.connect(level).connect(context.destination); click.start(now); click.stop(now+.09);
    noise.onended=()=>{void context.close().catch(()=>{});}; noise.start(now+.025); noise.stop(now+duration+.025);
  } catch { /* Audio is optional, including browsers that block playback. */ }
}

export function ThemedInvitationOpening({ mode, title, onReveal, compact=false }: { mode:"can"|"pumpkin";title:string;onReveal:()=>void;compact?:boolean }) {
  const can=mode==="can";
  const [muted,setMuted]=useState(false);
  const [done,setDone]=useState(false);
  const [count,setCount]=useState(0);
  const [position,setPosition]=useState<Point>({x:65,y:310});
  const [trail,setTrail]=useState<{from:Point;to:Point}|null>(null);
  const [split,setSplit]=useState<(Point & {round:number})|null>(null);
  const point=useRef<Point>({x:65,y:310});
  const round=useRef(0);
  const startTime=useRef<number|null>(null);
  const active=useRef(false);
  const pointer=useRef<{id:number;last:Point}|null>(null);
  const finishTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const trailTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{
    if(finishTimer.current!==null)clearTimeout(finishTimer.current);
    if(trailTimer.current!==null)clearTimeout(trailTimer.current);
  },[]);
  useEffect(()=>{
    if(can||done)return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id=0;
    const frame=(now:number)=>{
      if(startTime.current===null)startTime.current=now;
      const next=pumpkinPosition(Math.max(0,now-startTime.current),round.current,reduced);
      point.current=next;
      setPosition(next);
      id=window.requestAnimationFrame(frame);
    };
    id=window.requestAnimationFrame(frame);
    return ()=>window.cancelAnimationFrame(id);
  },[can,done]);
  function finish(skip=false) {
    if(active.current)return;
    active.current=true;setDone(true);pointer.current=null;
    if(can&&!skip&&!muted)playOpeningSound(true);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    finishTimer.current=setTimeout(onReveal,skip||reduced?0:can?850:520);
  }
  function local(event:PointerEvent<SVGSVGElement>):Point {
    const box=event.currentTarget.getBoundingClientRect();
    return {x:(event.clientX-box.left)*320/Math.max(1,box.width),y:(event.clientY-box.top)*260/Math.max(1,box.height)};
  }
  function start(event:PointerEvent<SVGSVGElement>) {
    if(active.current||!event.isPrimary||event.button!==0)return;
    pointer.current={id:event.pointerId,last:local(event)};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event:PointerEvent<SVGSVGElement>) {
    const drag=pointer.current;
    if(!drag||drag.id!==event.pointerId||active.current)return;
    const next=local(event), from=drag.last;
    // Accumulate short input steps so a slow swipe can still cut a pumpkin.
    if(Math.hypot(next.x-from.x,next.y-from.y)<6)return;
    drag.last=next;setTrail({from,to:next});
    if(trailTimer.current!==null)clearTimeout(trailTimer.current);
    trailTimer.current=setTimeout(()=>setTrail(null),110);
    const target=point.current;
    if(target.y>255||target.y<0||!sliceHitsTarget(from,next,target,34))return;
    // The next pumpkin starts below the screen; one target can only count once.
    const nextRound=round.current+1;
    round.current=nextRound;setCount(nextRound);setSplit({...target,round:nextRound});
    point.current={x:160,y:310};setPosition(point.current);startTime.current=performance.now()+480;
    if(!muted)playOpeningSound(false);
    if(nextRound>=targetCount)finish();
  }
  function end(event:PointerEvent<SVGSVGElement>) {
    if(pointer.current?.id!==event.pointerId)return;
    pointer.current=null;setTrail(null);
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  }
  return <div className={"cp-opening cp-themed-opening "+themedInvitationFonts+(compact?" cp-opening--compact":"")} data-mode={mode} data-revealing={done}>
    <div className="cp-themed-opening__card">
      {can&&<BotecoStrokes/>}
      <p className="cp-themed-opening__kicker">{can?"Chegou um convite pra você":"Você tem coragem?"}</p>
      <h2 className="cp-themed-opening__heading">{can?"Abre essa aí!":"Doces ou travessuras?"}</h2>
      <p className="cp-themed-opening__event">{title}</p>
      {can?<InvitationButton type="button" className="cp-can-button" aria-label="Abrir o lacre da latinha" onClick={()=>finish()} disabled={done}><BotecoCan title={title} opened={done}/></InvitationButton>:
        <>
          <p className="cp-themed-opening__instruction">Deslize o dedo ou o mouse para cortar 3 abóboras.</p>
          <svg viewBox="0 0 320 260" className="cp-pumpkin-game" role="img" aria-label="Área de jogo: deslize sobre as abóboras em movimento" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
            <path d="M0 0L85 63M0 0L103 21M0 0L29 105M0 0L0 110M18 0Q18 17 0 18M37 0Q37 37 0 37M59 0Q59 58 0 59M82 0Q82 83 0 83M340 0L258 75M320 0L236 29M320 0L320 100M300 0Q301 18 320 18M279 0Q283 40 320 40M255 0Q259 64 320 64" stroke="#a65b31" strokeWidth="1.5" fill="none" opacity=".6"/>
            {!done&&<g transform={"translate("+position.x+" "+position.y+") rotate("+((position.x-160)/5)+")"}><PumpkinShape/></g>}
            {split&&<SplitPumpkin key={split.round} x={split.x} y={split.y}/>}
            {trail&&<g pointerEvents="none" strokeLinecap="round"><path d={"M"+trail.from.x+" "+trail.from.y+"L"+trail.to.x+" "+trail.to.y} stroke="#ff982e" strokeWidth="12" opacity=".3"/><path d={"M"+trail.from.x+" "+trail.from.y+"L"+trail.to.x+" "+trail.to.y} stroke="#fff4ce" strokeWidth="3"/></g>}
          </svg>
          <div className="cp-pumpkin-progress" aria-live="polite"><span aria-hidden="true">{[0,1,2].map(i=><i key={i} data-cut={i<count}/>)}</span>{count} de 3 abóboras cortadas</div>
        </>}
      <p className="cp-themed-opening__instruction">{done?"Revelando seu convite…":can?"Toque no lacre da latinha!":"Três cortes e o convite é seu!"}</p>
      <InvitationButton className="cp-opening-alternative" type="button" disabled={done} aria-label="Revelar com um toque" onClick={()=>finish(!can)}>{can?"Abrir com um toque":"Pular jogo e ver convite"}</InvitationButton>
      <InvitationButton type="button" className="cp-theme-sound" aria-pressed={muted} onClick={()=>setMuted(v=>!v)}>{muted?"Ativar som":"Silenciar som"}</InvitationButton>
      {can&&<BotecoStrokes/>}
    </div>
  </div>;
}
