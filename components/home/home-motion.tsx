"use client";

import { useEffect, useRef } from "react";

/** Optional, progressively enhanced motion. Nothing is pinned and all copy stays in the DOM. */
export function HomeMotion() {
  const anchor=useRef<HTMLDivElement>(null);
  const introPlayed=useRef(false);
  useEffect(()=>{
    const homeElement=anchor.current?.closest<HTMLElement>(".cp-home");
    const heroElement=homeElement?.querySelector<HTMLElement>(".cp-home-hero");
    if(!homeElement||!heroElement)return;
    // Capture non-null DOM elements for asynchronous GSAP callbacks.
    const root:HTMLElement=homeElement;
    const hero:HTMLElement=heroElement;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed=false,generation=0;
    let teardown:(()=>void)|undefined;
    function stop(){
      generation++;
      teardown?.();
      teardown=undefined;
      hero.setAttribute("data-motion","false");
    }
    function start(){
      if(disposed||media.matches)return;
      const attempt=++generation;
      void Promise.all([import("gsap"),import("gsap/ScrollTrigger")]).then(([{gsap},{ScrollTrigger}])=>{
        if(disposed||media.matches||generation!==attempt)return;
        gsap.registerPlugin(ScrollTrigger);
        const context=gsap.context(()=>{},root);
        teardown=()=>context.revert();
        const seen=new WeakSet<Element>();
        let frame=0;
        function revealNew(){
          root.querySelectorAll<HTMLElement>(".cp-home-section .cp-home-heading,.cp-home-section .cp-home-lead,.cp-category-media,.cp-step,.cp-home-offer-card,.cp-faq-list details,.cp-final-card > img,.cp-home-final .cp-home-heading,.cp-home-footer .cp-home-wrap,[data-sales-image],[data-sales-reveal]").forEach((element)=>{
            if(seen.has(element))return;
            seen.add(element);
            const picture=element.matches(".cp-category-media,.cp-step-image,.cp-final-card > img,[data-sales-image]");
            // Never hide server-rendered content while waiting for scripts or a distant trigger.
            gsap.fromTo(element,picture?{clipPath:"inset(0% 0% 12% 0%)",opacity:.85}:{y:18,opacity:.35},{
              ...(picture?{clipPath:"inset(0% 0% 0% 0%)",opacity:1}:{y:0,opacity:1}),
              duration:picture ? .95 : .65,ease:picture?"power3.out":"power2.out",immediateRender:false,
              clearProps:picture?"clipPath,opacity":"transform,opacity",
              scrollTrigger:{trigger:element,start:"top 90%",once:true},
            });
          });
        }
        context.add(()=>{
          if(!introPlayed.current){
            introPlayed.current=true;
            const intro=gsap.timeline({defaults:{ease:"power2.out"}});
            intro.fromTo(".cp-hero-copy .cp-home-kicker",{opacity:0,y:12},{opacity:1,y:0,duration:.5,clearProps:"transform,opacity"})
              .fromTo(".cp-hero-copy h1",{opacity:.4,y:14},{opacity:1,y:0,duration:.65,clearProps:"transform,opacity"},"<.12")

              .fromTo(".cp-hero-copy .cp-home-lead,.cp-hero-copy .cp-home-actions,.cp-hero-note",{opacity:.3,y:12},{opacity:1,y:0,stagger:.12,duration:.6,clearProps:"transform,opacity"},"<.25");
          }
          // Each image moves inside its clipped frame, leaving native scrolling intact.
          root.querySelectorAll<HTMLElement>(".cps-hero-bg,.cps-photo,.cps-model-backdrop").forEach((frame)=>{
            const image=frame.querySelector("img");
            if(!image)return;
            const card=frame.closest(".cps-model-card");
            const trigger=card??frame;
            gsap.fromTo(image,{scale:1.12,yPercent:-3},{scale:1.12,yPercent:3,ease:"none",immediateRender:false,
              scrollTrigger:{trigger,start:"top bottom",end:"bottom top",scrub:.65}});
          });
          root.querySelectorAll<HTMLElement>(".cps-model-card").forEach((card)=>{
            const copy=card.querySelector(".cps-model-copy");
            const preview=card.querySelector(".cps-model-preview");
            if(copy&&preview){
              gsap.fromTo([copy,preview],{y:20,opacity:.65},{y:0,opacity:1,duration:.8,stagger:.12,ease:"power3.out",immediateRender:false,clearProps:"transform,opacity",
                scrollTrigger:{trigger:card,start:"top 85%",once:true}});
            }
          });
          const visual=root.querySelector(".cps-hero-visual");
          if(visual&&hero.getBoundingClientRect().bottom>0&&hero.getBoundingClientRect().top<window.innerHeight){
            gsap.fromTo(visual,{y:18,opacity:.72},{y:0,opacity:1,duration:1.05,ease:"power3.out",clearProps:"transform,opacity"});
          }
          const photo=root.querySelector(".cp-hero-photo");
          if(photo)gsap.to(photo,{y:16,ease:"none",scrollTrigger:{trigger:hero,start:"top top",end:"bottom top",scrub:.65}});
          revealNew();
          const finalPhoto=root.querySelector(".cps-final-photo img");
          if(finalPhoto)gsap.fromTo(finalPhoto,{scale:1.06},{scale:1.15,ease:"none",scrollTrigger:{trigger:finalPhoto,start:"top bottom",end:"bottom top",scrub:.7}});
        });
        function refresh(){
          if(frame)return;
          frame=window.requestAnimationFrame(()=>{frame=0;ScrollTrigger.refresh();});
        }
        // Offers may arrive through Suspense after the first layout.
        const mutations=new MutationObserver(()=>{context.add(revealNew);refresh();});
        mutations.observe(root,{childList:true,subtree:true});
        const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(refresh):null;
        resize?.observe(root);
        window.addEventListener("resize",refresh);
        hero.setAttribute("data-motion","true");
        refresh();
        teardown=()=>{
          mutations.disconnect();resize?.disconnect();window.removeEventListener("resize",refresh);
          if(frame)window.cancelAnimationFrame(frame);
          context.revert();
        };
      }).catch(()=>{if(!disposed&&generation===attempt)stop();});
    }
    function preferenceChanged(){stop();start();}
    if(media.addEventListener)media.addEventListener("change",preferenceChanged);
    else media.addListener(preferenceChanged);
    start();
    return ()=>{
      disposed=true;stop();
      if(media.removeEventListener)media.removeEventListener("change",preferenceChanged);
      else media.removeListener(preferenceChanged);
    };
  },[]);
  return <div ref={anchor} hidden aria-hidden="true"/>;
}
