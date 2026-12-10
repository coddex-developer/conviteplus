"use client";

import { ChristmasInvitationOpening } from "@/components/christmas-invitation-opening";
import { BalloonInvitationOpening } from "@/components/balloon-invitation-opening";
import { ThemedInvitationOpening } from "@/components/themed-invitation-opening";
import { InvitationButton } from "@/components/ui/invitation-controls";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { invitationReadableInk, type InvitationDesign } from "@/lib/invitation-design";

type Mode = Exclude<InvitationDesign["opening"], "none">;
type Colors = InvitationDesign["colors"];
const sparks = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i * Math.PI / 8) * (75 + (i % 3) * 20), y: Math.sin(i * Math.PI / 8) * (75 + (i % 3) * 20), delay: (i % 4) * 35 }));

type OpeningProps = { mode: Mode; colors: Colors; title: string; onReveal: () => void; compact?: boolean };

export function InvitationOpening(props: OpeningProps) {
  if (props.mode === "christmas-star") return <ChristmasInvitationOpening title={props.title} onReveal={props.onReveal} compact={props.compact}/>;
  if (props.mode === "balloons") return <BalloonInvitationOpening key={props.mode} title={props.title} onReveal={props.onReveal} compact={props.compact} />;
  if (props.mode === "can" || props.mode === "pumpkin") return <ThemedInvitationOpening key={props.mode} mode={props.mode} title={props.title} onReveal={props.onReveal} compact={props.compact} />;
  return <OriginalInvitationOpening {...props} />;
}

function OriginalInvitationOpening({ mode, colors, title, onReveal, compact = false }: OpeningProps) {
  const [distance, setDistance] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; distance: number } | null>(null);
  const active = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);
  function reveal() {
    if (active.current) return;
    active.current = true;
    setDragging(false); setDistance(0); setRevealing(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(onReveal, reduced ? 0 : 850);
  }
  function start(event: PointerEvent<HTMLButtonElement>) {
    if (active.current || !event.isPrimary || event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
    event.currentTarget.setPointerCapture(event.pointerId); setDragging(true);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    current.distance = Math.max(0, Math.min(110, mode === "envelope" ? current.y - event.clientY : event.clientX - current.x));
    setDistance(current.distance);
  }
  function end(event: PointerEvent<HTMLButtonElement>, canceled = false) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!canceled && current.distance >= 45) reveal();
    else { setDragging(false); setDistance(0); }
  }
  const envelope = mode === "envelope";
  const style = { "--opening-bg": colors.background, "--opening-paper": colors.card, "--opening-ink": colors.text, "--opening-accent": colors.button, "--opening-on-accent": invitationReadableInk(colors.button), "--opening-drag": distance + "px" } as CSSProperties;
  return <div className={`cp-opening ${compact ? "cp-opening--compact" : ""}`} data-mode={mode} data-revealing={revealing} data-dragging={dragging} style={style}>
    <div className="cp-opening-card">
      <p className="cp-opening-kicker">Um convite especial para você</p>
      <h2>{title}</h2>
      <div className="cp-opening-stage">
        {envelope ? <div aria-hidden="true" className="cp-envelope">
          <div className="cp-envelope-back"/>
          <div className="cp-envelope-letter"><span>✦</span><i/><i/><i/></div>
          <div className="cp-envelope-front"/>
          <div className="cp-envelope-flap"/>
        </div> : <div className="cp-magic-orb" aria-hidden="true"><span>✧</span></div>}
        <InvitationButton type="button" className="cp-opening-handle" aria-label={envelope ? "Arraste o lacre para cima ou pressione Enter para abrir" : "Deslize para a direita ou pressione Enter para revelar"} disabled={revealing}
          onPointerDown={start} onPointerMove={move} onPointerUp={event=>end(event)} onPointerCancel={event=>end(event,true)} onLostPointerCapture={event=>end(event,true)} onClick={event=>{ if (event.detail === 0) reveal(); }}>
          {envelope ? "↑" : "✦"}
        </InvitationButton>
        <div className="cp-opening-sparks" aria-hidden="true">{sparks.map((s,i)=><span key={i} style={{"--spark-x":s.x+"px","--spark-y":s.y+"px","--spark-delay":s.delay+"ms"} as CSSProperties}>✦</span>)}</div>
      </div>
      <p className="cp-opening-instruction">{revealing ? "Revelando seu convite…" : envelope ? "Arraste o lacre para cima" : "Deslize a estrela para a direita"}</p>
      <InvitationButton type="button" className="cp-opening-alternative" onClick={reveal} disabled={revealing}>{envelope ? "Abrir com um toque" : "Revelar com um toque"}</InvitationButton>
    </div>
  </div>;
}
