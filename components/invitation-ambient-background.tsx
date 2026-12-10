import type { CSSProperties } from "react";
import type { InvitationDesign } from "@/lib/invitation-design";

type Mode = InvitationDesign["backgroundMotion"];

/** Decorative, deterministic CSS particles. No requests, timers, canvas, or event interception. */
export function InvitationAmbientBackground({mode,paused=false}:{mode:Mode;paused?:boolean}) {
  if(mode==="none")return null;
  const count=mode==="neon"?5:mode==="snow-gold"?34:24;
  return <div className="cp-ambient" data-background-motion={mode} data-paused={paused} aria-hidden="true">
    {Array.from({length:count},(_,i)=>{
      const kind=mode==="snow-gold"?(i<21?"snow":"gold"):mode;
      const glyph=kind==="snow"?(i%3===0?"❄":"•"):kind==="stars"?"✦":kind==="hearts"?"♥":"";
      return <span key={i} data-particle={kind} style={{
        "--particle-x":(5+i*37%91)+"%",
        "--particle-y":(5+i*23%91)+"%",
        "--particle-size":(kind==="neon"?120+i*24:kind==="gold"||kind==="fireflies"?3+i%4:8+i%6*2)+"px",
        "--particle-drift":((i%2?-1:1)*(10+i%7*7))+"px",
        "--particle-duration":(kind==="snow"||kind==="petals"?10+i%7*2:kind==="bubbles"||kind==="hearts"?8+i%6*2:3+i%6*1.1)+"s",
        "--particle-delay":(-i*1.73)+"s",
      } as CSSProperties}>{glyph}</span>;
    })}
  </div>;
}
