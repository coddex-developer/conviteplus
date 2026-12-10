import { useId } from "react";

export function ChristmasGarland() {
  return <svg viewBox="0 0 340 112" className="cp-xmas-garland" aria-hidden="true">
    <path d="M0 7Q170 40 340 7" fill="none" stroke="var(--cp-xmas-wood)" strokeWidth="2"/>
    {Array.from({length:8},(_,i)=>{
      const x=8+i*42,y=8+Math.sin(i/7*Math.PI)*16;
      return <path key={i} d={"M"+x+" "+y+"h29v35l-14.5-9-14.5 9Z"} fill={i%2?"var(--cp-xmas-red)":"var(--cp-xmas-green)"}/>;
    })}
    {[{x:47,y:75,r:23,c:"red"},{x:165,y:73,r:16,c:"gold"},{x:291,y:78,r:26,c:"green"}].map((o,i)=><g key={i} className="cp-xmas-hanging">
      <path d={"M"+o.x+" 21V"+(o.y-o.r-5)} stroke="var(--cp-xmas-gold-dark)" strokeWidth="1.7"/>
      <rect x={o.x-5} y={o.y-o.r-6} width="10" height="7" rx="2" fill="var(--cp-xmas-gold)"/>
      <circle cx={o.x} cy={o.y} r={o.r} fill={"var(--cp-xmas-"+o.c+")"}/>
      <path d={"M"+(o.x-o.r+2)+" "+(o.y-4)+"Q"+o.x+" "+(o.y-14)+" "+(o.x+o.r-2)+" "+(o.y-4)+"M"+(o.x-o.r+2)+" "+(o.y+7)+"Q"+o.x+" "+(o.y-2)+" "+(o.x+o.r-2)+" "+(o.y+7)} fill="none" stroke="var(--cp-xmas-gold)" strokeWidth="2"/>
      <ellipse cx={o.x-o.r*.3} cy={o.y-o.r*.35} rx={o.r*.26} ry={o.r*.13} fill="white" opacity=".38" transform={"rotate(-30 "+(o.x-o.r*.3)+" "+(o.y-o.r*.35)+")"}/>
    </g>)}
  </svg>;
}

function Gift({x,y,w,h,red=false}:{x:number;y:number;w:number;h:number;red?:boolean}){
  return <g>
    <rect x={x} y={y} width={w} height={h} rx="3" fill={red?"var(--cp-xmas-red)":"var(--cp-xmas-green)"}/>
    <rect x={x-3} y={y-5} width={w+6} height="12" rx="3" fill="var(--cp-xmas-gold)"/>
    <rect x={x+w*.43} y={y-5} width={w*.14} height={h+5} fill={red?"var(--cp-xmas-gold)":"var(--cp-xmas-red-light)"}/>
    <path d={"M"+(x+w/2)+" "+(y-5)+"q"+(-w*.49)+" -20 "+(-w*.4)+" -25q"+(w*.23)+" -5 "+(w*.4)+" 25q"+(w*.4)+" -32 "+(w*.46)+" -20q"+(w*.04)+" 11 "+(-w*.46)+" 20"} fill={red?"var(--cp-xmas-gold)":"var(--cp-xmas-red-light)"}/>
  </g>;
}

export function ChristmasTree({lit,compact=false}:{lit:boolean;compact?:boolean}) {
  const treeId=useId(), redId=useId(), goldId=useId(),greenId=useId(),starId=useId();
  const lights=[[122,139],[145,147],[170,151],[195,147],[218,139],[93,213],[124,225],[155,231],[185,231],[216,223],[246,213],[57,282],[94,299],[132,310],[170,314],[208,310],[246,299],[283,282]];
  return <svg viewBox="0 0 340 375" className={"cp-xmas-tree"+(compact?" cp-xmas-tree--compact":"")} aria-hidden="true" data-lit={lit}>
    <defs>
      <linearGradient id={treeId} x1="0" x2="1" y1="0" y2=".65"><stop stopColor="var(--cp-xmas-green-light)"/><stop offset="1" stopColor="var(--cp-xmas-green-dark)"/></linearGradient>
      <radialGradient id={redId} cx=".28" cy=".23" r=".85"><stop stopColor="var(--cp-xmas-red-light)"/><stop offset="1" stopColor="var(--cp-xmas-red)"/></radialGradient>
      <radialGradient id={goldId} cx=".3" cy=".2" r=".82"><stop stopColor="var(--cp-xmas-cream)"/><stop offset="1" stopColor="var(--cp-xmas-gold-dark)"/></radialGradient>
      <radialGradient id={greenId} cx=".26" cy=".2" r=".9"><stop stopColor="var(--cp-xmas-green-light)"/><stop offset="1" stopColor="var(--cp-xmas-green-dark)"/></radialGradient>
      <radialGradient id={starId}><stop stopColor="var(--cp-xmas-cream)"/><stop offset="1" stopColor="var(--cp-xmas-gold)"/></radialGradient>
    </defs>
    <g className="cp-xmas-flake" fill="var(--cp-xmas-gold-dark)" fontSize="23"><text x="16" y="112">❄</text><text x="288" y="183">❄</text><text x="37" y="228" fontSize="16">✧</text></g>
    <ellipse cx="170" cy="353" rx="141" ry="12" fill="var(--cp-xmas-wood)" opacity=".12"/>
    <rect x="151" y="284" width="38" height="62" rx="5" fill="var(--cp-xmas-wood)"/>
    <g fill={"url(#"+treeId+")"} stroke="var(--cp-xmas-green-dark)" strokeWidth="1.3">
      <path d="M170 174L301 309Q170 352 39 309Z"/>
      <path d="M170 110L269 237Q170 270 71 237Z"/>
      <path d="M170 63L234 161Q170 181 106 161Z"/>
    </g>
    <g fill="none" stroke="var(--cp-xmas-gold)" strokeWidth="4" strokeLinecap="round"><path d="M118 137Q170 166 222 137"/><path d="M86 211Q170 249 254 211"/><path d="M52 280Q170 347 288 280"/></g>
    <g className="cp-xmas-lights" fill="var(--cp-xmas-cream)">{lights.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r="4.4" className="cp-xmas-light" style={{animationDelay:(i%5)*-.42+"s"}}/>)}</g>
    {[{x:166,y:130,r:11,g:greenId},{x:116,y:188,r:14,g:redId},{x:218,y:206,r:14,g:goldId},{x:97,y:278,r:15,g:goldId},{x:168,y:267,r:16,g:greenId},{x:253,y:277,r:15,g:redId}].map((o,i)=><g key={i}>
      <rect x={o.x-4} y={o.y-o.r-6} width="8" height="7" rx="2" fill="var(--cp-xmas-gold-dark)"/>
      <circle cx={o.x} cy={o.y} r={o.r} fill={"url(#"+o.g+")"}/>
      <path d={"M"+(o.x-o.r+2)+" "+o.y+"Q"+o.x+" "+(o.y-9)+" "+(o.x+o.r-2)+" "+o.y} fill="none" stroke="var(--cp-xmas-gold)" strokeWidth="1.5"/>
    </g>)}
    <Gift x={29} y={319} w={76} h={45}/><Gift x={116} y={341} w={51} h={32} red/><Gift x={231} y={322} w={71} h={47} red/>
    {lit&&<g className="cp-xmas-lit-star" data-christmas-star="lit" transform="translate(170 42)">
      <circle className="cp-xmas-star-halo" r="36" fill="var(--cp-xmas-gold)" opacity=".28"/>
      <g className="cp-xmas-star-rays" stroke="var(--cp-xmas-gold-dark)" strokeWidth="2.2" strokeLinecap="round">{Array.from({length:12},(_,i)=><path key={i} transform={"rotate("+i*30+")"} d="M0 -35V-45"/>)}</g>
      <path d="M0-31L9-9L33-7L15 8L20 30L0 18L-20 30L-15 8L-33-7L-9-9Z" fill={"url(#"+starId+")"} stroke="var(--cp-xmas-gold-dark)" strokeWidth="2"/>
      <path d="M0 -31V0L-33 -7L-9 -9Z M0 0L20 30L0 18Z" fill="var(--cp-xmas-cream)" opacity=".8"/>
    </g>}
  </svg>;
}
