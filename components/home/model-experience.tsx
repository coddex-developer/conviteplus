"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import { ArrowLeft, ArrowRight, ArrowUpRight, Palette } from "lucide-react";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { DEFAULT_INVITATION_DESIGN, INVITATION_TEMPLATE_CATALOG, OCCASION_CATALOG, designForTemplate, INVITATION_PALETTES } from "@/lib/invitation-design";

const occasionModels = OCCASION_CATALOG.map(occasion=>INVITATION_TEMPLATE_CATALOG.find(template=>template.occasion===occasion.id)).filter((item): item is (typeof INVITATION_TEMPLATE_CATALOG)[number]=>Boolean(item));
const featured = [...occasionModels, ...INVITATION_TEMPLATE_CATALOG.filter(template=>["boteco-brasileiro","noite-de-halloween","natal-encantado","poster-neon"].includes(template.id)&&!occasionModels.some(model=>model.id===template.id))];
const paletteOptions = ["original","salvia","champagne","noite","lilas"] as const;

function Model({ index, palette = "original", title }: { index: number; palette?: (typeof paletteOptions)[number]; title?: string }) {
  const model=featured[index];
  const occasion=OCCASION_CATALOG.find(item=>item.id===model.occasion)!;
  const example=occasion.example;
  const design=designForTemplate({...DEFAULT_INVITATION_DESIGN,message:example.message}, model.id);
  return <InvitationAppearance compact previewMode showMapLink={false} design={palette==="original"?design:{...design,colors:INVITATION_PALETTES[palette]}} event={{eventName:title?.trim()||example.title,dateOfEvent:example.date,timeOfEvent:example.time,addressOfEvent:example.venue,city:"",state:""}} />;
}

export function HomeModelExperience() {
  const root=useRef<HTMLElement>(null);
  const [active,setActive]=useState(0);
  const [motion,setMotion]=useState(false);
  const backdrop=useRef<HTMLDivElement>(null);
  const [palette,setPalette]=useState<(typeof paletteOptions)[number]>("original");
  const [title,setTitle]=useState("");
  const triggerRef=useRef<{start:number;end:number}|null>(null);
  useEffect(()=>{
    const rootElement = root.current;
    if (!rootElement) return;
    const el: HTMLElement = rootElement;
    let alive=true, generation=0, dispose:(()=>void)|undefined;
    const preference=window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 650px)");
    function start(){
      if(preference.matches)return;
      const attempt=++generation;
      void Promise.all([import("gsap"),import("gsap/ScrollTrigger")]).then(([{gsap},{ScrollTrigger}])=>{
        if(!alive||attempt!==generation||preference.matches)return;
        gsap.registerPlugin(ScrollTrigger);
        setMotion(true);
        const context=gsap.context(()=>{
          const progress={value:0};
          const timeline=gsap.timeline({scrollTrigger:{trigger:el,start:"top top+=64",end:"bottom bottom",scrub:.4,invalidateOnRefresh:true,onRefresh:trigger=>{triggerRef.current={start:trigger.start,end:trigger.end};}}});
          timeline.to(progress,{value:featured.length-1,duration:1,ease:"none",onUpdate:()=>{const next=Math.round(progress.value);setActive(old=>old===next?old:next);if(backdrop.current)backdrop.current.style.setProperty("--photo-zoom",String(1.04+.14*Math.abs(progress.value%1-.5)*2));}});
          timeline.fromTo(".cp-gallery-light",{xPercent:-24,opacity:.4},{xPercent:24,opacity:1,duration:1,ease:"none"},0);
        },el);
        dispose=()=>{context.revert();triggerRef.current=null;};
        requestAnimationFrame(()=>ScrollTrigger.refresh());
      }).catch(()=>{if(alive)setMotion(false);});
    }
    function change(){generation++;dispose?.();dispose=undefined;setMotion(false);if(!preference.matches)start();}
    start();preference.addEventListener("change",change);
    return()=>{alive=false;preference.removeEventListener("change",change);dispose?.();};
  },[]);
  function select(index:number){
    const next=Math.max(0,Math.min(featured.length-1,index));setActive(next);setPalette("original");setTitle("");
    const trigger=triggerRef.current;
    if(motion&&trigger){window.scrollTo({top:trigger.start+(trigger.end-trigger.start)*(next/Math.max(1,featured.length-1)),behavior:"instant"});}
  }
  const model=featured[active];
  const occasion=OCCASION_CATALOG.find(item=>item.id===model.occasion)!;
  return <section ref={root} id="modelos" className="cp-gallery" data-motion={motion?"true":"false"}>
    <div className="cp-gallery-stage">
      <div ref={backdrop} className="cp-gallery-backdrop" aria-hidden="true">{featured.map((item,i)=><div key={item.id} data-active={active===i?"true":"false"} className="cp-gallery-photo" style={{backgroundImage: "url("+JSON.stringify(item.photo)+")"}} />)}</div>
      <div className="cp-gallery-light" aria-hidden="true"/>
      <div className="cp-home-wrap cp-gallery-wrap">
        <div className="cp-gallery-copy"><p className="cp-home-kicker">02 / O seu convite</p><h2 className="cp-home-heading">Cada história<br/>tem seu estilo.</h2><p className="cp-home-lead">Explore os modelos que você encontra de verdade no Studio.</p></div>
        <div className="cp-gallery-deck">
          {[-1,0,1].map(offset=>{
            const idx=(active+offset+featured.length)%featured.length;
            return <div key={offset===0?"center":offset} className={"cp-gallery-card cp-gallery-card--"+(offset===0?"center":offset<0?"left":"right")} aria-hidden={offset!==0} inert={offset!==0}>
              <Model index={idx} palette={offset===0?palette:"original"} title={offset===0?title:undefined}/>
            </div>;
          })}
        </div>
        <div className="cp-gallery-controls">
          <ControlButton type="button" aria-label="Modelo anterior" disabled={active===0} onClick={()=>select(active-1)}><ArrowLeft size={20}/></ControlButton>
          <div className="cp-gallery-label" aria-live="polite"><span>{occasion.label} · {active+1}/{featured.length}</span><strong>{model.label}</strong></div>
          <ControlButton type="button" aria-label="Próximo modelo" disabled={active===featured.length-1} onClick={()=>select(active+1)}><ArrowRight size={20}/></ControlButton>
        </div>
        <div className="cp-gallery-custom">
          <label><span><Palette size={15}/> Experimente uma cor</span><ControlSelect aria-label="Paleta do convite" value={palette} onChange={e=>setPalette(e.target.value as typeof palette)}>{paletteOptions.map(value=><option key={value} value={value}>{value==="original"?"Original do modelo":value.charAt(0).toUpperCase()+value.slice(1)}</option>)}</ControlSelect></label>
          <label><span>Personalize o título</span><ControlInput type="text" maxLength={45} placeholder={occasion.example.title} value={title} onChange={e=>setTitle(e.target.value)}/></label>
          <Link href="/entrar" className="cp-home-primary" data-home-cta="create">Criar no Studio <ArrowUpRight size={16}/></Link>
        </div>
        <p className="cp-gallery-disclaimer">Dados de demonstração do próprio catálogo · {INVITATION_TEMPLATE_CATALOG.length} modelos no catálogo do Studio.</p>
      </div>
    </div>
  </section>;
}
