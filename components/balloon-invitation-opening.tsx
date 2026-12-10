"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { InvitationButton } from "@/components/ui/invitation-controls";
import { invitationFontVariables } from "@/lib/invitation-fonts";
import { BALLOON_COUNT, balloonSegmentHit, recordBalloonPop } from "@/lib/balloon-opening";

const balloons = [
  { x:50,y:24,kind:"pink",delay:0 },
  { x:25,y:40,kind:"aurora",delay:-.7 },
  { x:76,y:42,kind:"magenta",delay:-1.2 },
  { x:37,y:63,kind:"violet",delay:-1.7 },
  { x:64,y:62,kind:"rose",delay:-2.1 },
] as const;
type Point = { x:number; y:number };
type Burst = Point & { id:number };

function playPop(context:AudioContext, id:number) {
  // A short broadband pressure transient, with a low pitched snap.
  const t=context.currentTime, duration=.13;
  const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) {
    const elapsed=i/context.sampleRate;
    data[i]=(Math.random()*2-1)*Math.exp(-elapsed*61);
  }
  const source=context.createBufferSource();source.buffer=buffer;
  const filter=context.createBiquadFilter();filter.type="bandpass";filter.frequency.value=1700+id*180;filter.Q.value=.55;
  const gain=context.createGain();gain.gain.setValueAtTime(.34,t);gain.gain.exponentialRampToValueAtTime(.001,t+duration);
  source.connect(filter).connect(gain).connect(context.destination);
  const snap=context.createOscillator(), snapGain=context.createGain();
  snap.type="triangle";snap.frequency.setValueAtTime(470+id*19,t);snap.frequency.exponentialRampToValueAtTime(95,t+.045);
  snapGain.gain.setValueAtTime(.12,t);snapGain.gain.exponentialRampToValueAtTime(.001,t+.05);
  snap.connect(snapGain).connect(context.destination);
  source.start(t);source.stop(t+duration);snap.start(t);snap.stop(t+.06);
}

function Confetti({ burst }: { burst:Burst }) {
  return <div aria-hidden="true" className="cp-balloon-burst" style={{left:burst.x+"%",top:burst.y+"%"}}>
    <span className="cp-balloon-flash"/>
    {Array.from({length:20},(_,i)=>{
      const angle=i*Math.PI*2/20+burst.id*.41;
      const speed=32+(i*17%61);
      const dx=Math.cos(angle)*speed, dy=Math.sin(angle)*speed;
      return <i key={i} data-color={i%5} data-shape={i%3} className="cp-balloon-confetti" style={{
        "--burst-x":dx+"px","--burst-y":(dy-24)+"px",
        "--fall-x":dx*1.65+"px","--fall-y":(dy+145+(i%4)*14)+"px",
        "--spin":(i%2?-1:1)*(160+i*31)+"deg",
        "--duration":(850+i%6*72)+"ms",
      } as CSSProperties}/>;
    })}
  </div>;
}

export function BalloonInvitationOpening({title,onReveal,compact=false}:{title:string;onReveal:()=>void;compact?:boolean}) {
  const [popped,setPopped]=useState<readonly number[]>([]);
  const [bursts,setBursts]=useState<Burst[]>([]);
  const [muted,setMuted]=useState(false);
  const [revealing,setRevealing]=useState(false);
  const current=useRef<readonly number[]>([]);
  const finished=useRef(false);
  const stage=useRef<HTMLDivElement>(null);
  const pointer=useRef<{id:number;point:Point}|null>(null);
  const audio=useRef<AudioContext|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{
    if(timer.current!==null)clearTimeout(timer.current);
    const context=audio.current;
    audio.current=null;
    if(context && context.state!=="closed")void context.close().catch(()=>{});
  },[]);

  function sound(id:number) {
    if(muted)return;
    try {
      const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
      if(!Audio)return;
      const context=audio.current??new Audio();
      audio.current=context;
      if(context.state==="suspended")void context.resume().catch(()=>{});
      playPop(context,id);
    }catch{/* The invitation remains playable if audio is unsupported or blocked. */}
  }

  function reveal(skip=false) {
    if(finished.current)return;
    finished.current=true;pointer.current=null;setRevealing(true);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Allow the final burst to scatter and fall before revealing the invitation.
    timer.current=setTimeout(onReveal,skip||reduced?0:1320);
  }

  function pop(id:number) {
    if(finished.current)return;
    const next=recordBalloonPop(current.current,id);
    if(next===current.current)return;
    current.current=next;
    const playfield=stage.current?.getBoundingClientRect();
    const body=stage.current?.querySelector<HTMLElement>('[data-balloon-body="'+id+'"]')?.getBoundingClientRect();
    const x=playfield&&body&&playfield.width?(body.left+body.width/2-playfield.left)*100/playfield.width:balloons[id].x;
    const y=playfield&&body&&playfield.height?(body.top+body.height/2-playfield.top)*100/playfield.height:balloons[id].y;
    setPopped(next);setBursts(previous=>[...previous,{id,x,y}]);
    sound(id);
    if(next.length===BALLOON_COUNT)reveal();
  }

  function start(event:PointerEvent<HTMLDivElement>) {
    if(finished.current||!event.isPrimary||event.button!==0)return;
    pointer.current={id:event.pointerId,point:{x:event.clientX,y:event.clientY}};
  }
  function move(event:PointerEvent<HTMLDivElement>) {
    const drag=pointer.current;
    if(!drag||drag.id!==event.pointerId||finished.current)return;
    const to={x:event.clientX,y:event.clientY}, from=drag.point;
    if(Math.hypot(to.x-from.x,to.y-from.y)<3)return;
    drag.point=to;
    if(!event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.setPointerCapture(event.pointerId);
    // Hit-test every visible balloon against the full swipe segment (not just the endpoint).
    // Capture at the playfield after movement so a popped target cannot interrupt the swipe.
    for(let id=0;id<BALLOON_COUNT;id++){
      if(current.current.includes(id))continue;
      const body=stage.current?.querySelector<HTMLElement>('[data-balloon-body="'+id+'"]');
      if(body&&balloonSegmentHit(from,to,body.getBoundingClientRect()))pop(id);
    }
  }
  function end(event:PointerEvent<HTMLDivElement>) {
    if(pointer.current?.id===event.pointerId)pointer.current=null;
  }

  return <div className={"cp-opening cp-balloon-opening "+invitationFontVariables+(compact?" cp-opening--compact":"")} data-mode="balloons" data-revealing={revealing}>
    <div className="cp-balloon-card">
      <p className="cp-balloon-kicker">Você recebeu um convite</p>
      <h2 className="cp-balloon-heading">Estoure os balões!</h2>
      <p className="cp-balloon-instructions">Toque ou passe o dedo sobre eles para abrir.</p>
      <p className="cp-balloon-event">{title}</p>
      <div className="cp-balloon-progress" role="status" aria-live="polite">
        <span className="cp-balloon-dots" aria-hidden="true">{balloons.map((_,id)=><i key={id} data-popped={popped.includes(id)}/>)}</span>
        <span>{popped.length} de {BALLOON_COUNT} balões estourados</span>
      </div>
      <div ref={stage} className="cp-balloon-stage" role="group" aria-label="Cinco balões para estourar"
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={event=>{if(event.target===event.currentTarget)end(event);}} onPointerLeave={event=>{if(!event.currentTarget.hasPointerCapture(event.pointerId))end(event);}}>
        <div className="cp-balloon-stars" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{left:(7+i*37%89)+"%",top:(6+i*23%88)+"%"}}/>)}</div>
        {balloons.map((balloon,id)=>{
          const isPopped=popped.includes(id);
          return <InvitationButton key={id} type="button" className="cp-balloon-target" data-balloon-id={id} data-kind={balloon.kind} data-popped={isPopped} disabled={isPopped||revealing}
            aria-label={"Estourar balão "+(id+1)} onClick={()=>pop(id)}
            style={{left:balloon.x+"%",top:balloon.y+"%","--float-delay":balloon.delay+"s"} as CSSProperties}>
            <span aria-hidden="true" className="cp-balloon-body" data-balloon-body={id}/>
            <span aria-hidden="true" className="cp-balloon-knot"/>
            <svg aria-hidden="true" viewBox="0 0 20 67" className="cp-balloon-string"><path d="M10 0Q3 12 11 26T9 48T12 66" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
          </InvitationButton>;
        })}
        {bursts.map(burst=><Confetti key={burst.id} burst={burst}/>)}
      </div>
      <p className="cp-balloon-instructions">{revealing?"Seu convite está chegando…":"Estoure todos os cinco balões!"}</p>
      <div className="cp-balloon-controls">
        <InvitationButton type="button" aria-label="Revelar com um toque" className="cp-opening-alternative" disabled={revealing} onClick={()=>reveal(true)}>Pular e abrir convite</InvitationButton>
        <InvitationButton type="button" className="cp-balloon-sound" aria-pressed={muted} onClick={()=>setMuted(value=>!value)}>{muted?"Ativar som":"Silenciar som"}</InvitationButton>
      </div>
    </div>
  </div>;
}
