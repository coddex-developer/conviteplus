"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";

export function BrandFilm() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [motion, setMotion] = useState(false);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    const rootElement = root.current, canvasElement = canvas.current;
    if (!rootElement || !canvasElement || !stage.current) return;
    // Capture narrowed DOM references before entering asynchronous callbacks.
    const container: HTMLElement = rootElement;
    const surface: HTMLCanvasElement = canvasElement;
    let alive=true, generation=0, cleanup: (()=>void)|undefined;
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    function start(){
      if(preference.matches || !alive) return;
      const attempt=++generation;
      void Promise.all([import("gsap"),import("gsap/ScrollTrigger"),import("./brand-film-scene.js")]).then(([{gsap},{ScrollTrigger},{createBrandFilm}])=>{
        if(!alive || attempt!==generation || preference.matches) return;
        gsap.registerPlugin(ScrollTrigger);
        let film: ReturnType<typeof createBrandFilm>;
        try { film=createBrandFilm(surface); } catch { setFailed(true); return; }
        const state={p:0};
        const context=gsap.context(()=>{
          const timeline=gsap.timeline({scrollTrigger:{
            trigger:container,start:"top top+=64",end:"bottom bottom",
            scrub:.55,invalidateOnRefresh:true
          }});
          timeline.to(state,{p:1,ease:"none",duration:1,onUpdate:()=>{
            film.draw(state.p);
            setChapter(old=>{const next=state.p<.31?0:state.p<.76?1:2;return old===next?old:next;});
          }},0);
        },container);
        const onLost=(event:Event)=>{event.preventDefault();setFailed(true);setReady(false);setMotion(false);context.revert();};
        surface.addEventListener("webglcontextlost",onLost);
        cleanup=()=>{surface.removeEventListener("webglcontextlost",onLost);context.revert();film.dispose();};
        if(alive){setMotion(true);setReady(true);requestAnimationFrame(()=>ScrollTrigger.refresh());}
      }).catch(()=>{if(alive)setFailed(true);});
    }
    function change(){generation++;cleanup?.();cleanup=undefined;setReady(false);setMotion(false);setChapter(0);setFailed(false);if(!preference.matches)start();}
    start();preference.addEventListener("change",change);
    return()=>{alive=false;preference.removeEventListener("change",change);cleanup?.();};
  },[]);
  const copy=[
    {eyebrow:"01 / A primeira impressão",title:"O seu momento começa aqui.",sub:"Crie um convite que traduza a emoção do seu próximo encontro."},
    {eyebrow:"02 / A surpresa",title:"Muito além de um convite.",sub:"Personalize cada detalhe e compartilhe a celebração com quem importa."},
    {eyebrow:"03 / A experiência",title:"O próximo capítulo é seu.",sub:"Descubra os modelos reais e transforme a sua ideia em um convite digital."},
  ];
  return <section ref={root} className="cp-film" data-motion={motion&&!failed?"true":"false"} aria-label="Apresentação ConvitePlus">
    <div ref={stage} className="cp-film-stage">
      <div className="cp-film-ambient" aria-hidden="true" />
      <div className="cp-film-visual" aria-hidden="true">
        <div className="cp-film-halo" />
        <Image src="/api/public/brand-logo?variant=icon" alt="" width={650} height={650} unoptimized priority className={"cp-film-poster "+(ready?"cp-film-poster--hidden":"")} />
        <canvas ref={canvas} className={"cp-film-canvas "+(ready?"cp-film-canvas--ready":"")} />
      </div>
      <div className="cp-film-content">
        <p className="cp-home-kicker">{copy[chapter].eyebrow}</p>
        <h1>{copy[chapter].title}</h1>
        <p className="cp-film-description">{copy[chapter].sub}</p>
        <div className="cp-home-actions"><Link href="/entrar" data-home-cta="create" className="cp-home-primary">Criar meu convite <ArrowUpRight size={18}/></Link><a href="#modelos" className="cp-home-secondary">Ver modelos</a></div>
        <p className="cp-film-note">Crie e personalize gratuitamente. A publicação usa créditos ou assinatura.</p>
      </div>
      <div className="cp-film-footer"><a href="#modelos" className="cp-film-scroll"><ArrowDown size={17}/> Explore a experiência</a><div className="cp-film-steps" aria-hidden="true">{copy.map((_,i)=><span key={i} data-active={i===chapter?"true":"false"}/>)}</div><span className="cp-film-index">0{chapter+1} / 03</span></div>
    </div>
  </section>;
}
