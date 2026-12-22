"use client";

import { useEffect, useRef } from "react";

/** Native scroll enhancement; headings and body copy never translate or start hidden. */
export function HomeMotion() {
  const anchor=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=anchor.current?.closest<HTMLElement>(".cp-home");
    const header=root?.querySelector<HTMLElement>(".cp-home-header");
    const hero=root?.querySelector<HTMLElement>(".cp-home-hero");
    const stack=root?.querySelector<HTMLElement>(".cps-model-stack");
    if(!root||!header||!hero||!stack)return;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    // Older Safari releases lack CSS scroll timelines. Move only the background.
    const cover=CSS.supports("animation-timeline:scroll()") ? null : hero.querySelector<HTMLElement>(".cps-editorial-cover");
    let lastOffset=-1;
    const seen=new WeakSet<HTMLElement>();
    const pending=new Set<HTMLElement>();
    const cards=Array.from(stack.querySelectorAll<HTMLElement>(".cps-model-card"));
    let frame=0;
    let observer:IntersectionObserver|null=null;
    const sideSelector=".cp-step,.cp-home-offer-card,.cps-solutions-list article,.cps-demo-dashboard,.cps-photo";
    const fadeSelector=".cps-demo-real-preview,.cps-demo-response,.cps-final-photo,.cps-model-preview";
    const selector=sideSelector+","+fadeSelector;
    // Layout reads run on resize/content changes, never for every scroll frame.
    function layout(){
      // Use the measured header, including the floating inset, not a fixed desktop guess.
      const headerHeight=Math.ceil(header!.getBoundingClientRect().height);
      const top=headerHeight+22;
      root!.style.setProperty("--cps-stack-top",top+"px");
      const tallest=Math.max(0,...cards.map(card=>Math.ceil(card.getBoundingClientRect().height)));
      const viewport=window.visualViewport?.height??window.innerHeight;
      stack!.dataset.stack=String(!media.matches&&tallest>0&&viewport>=top+tallest+Math.max(0,cards.length-1)*5+20);
    }
    function scroll(){
      const next=String(window.scrollY>12);
      if(root!.dataset.scrolled!==next)root!.dataset.scrolled=next;
      if(cover){
        const offset=media.matches ? 0 : Math.min(30,Math.max(0,window.scrollY)*.05);
        if(offset!==lastOffset){
          cover.style.transform=offset ? "translate3d(0,"+offset+"px,0) scale("+(1+offset/280)+")" : "";
          lastOffset=offset;
        }
      }
    }
    function schedule(){
      if(frame)return;
      frame=window.requestAnimationFrame(()=>{frame=0;scroll();layout();});
    }
    function register(){
      root!.querySelectorAll<HTMLElement>(selector).forEach((element,index)=>{
        if(seen.has(element)||pending.has(element))return;
        if(media.matches||!observer){seen.add(element);return;}
        // Only animate a card when it first enters the viewport. It is visible otherwise.
        if(element.getBoundingClientRect().top<window.innerHeight+48){seen.add(element);return;}
        const stepIndex=element.classList.contains("cp-step") ? Array.from(element.parentElement?.children ?? []).indexOf(element) : index;
        element.dataset.cpsSide=element.matches(sideSelector)?(stepIndex%2===0?"left":"right"):"fade";
        // Prepare the initial offset while still offscreen; never snap a visible card backwards.
        element.dataset.cpsEnter="pending";
        pending.add(element);
        observer.observe(element);
      });
    }
    function preferenceChanged(){
      observer?.disconnect();
      observer=null;
      pending.clear();
      root!.querySelectorAll<HTMLElement>("[data-cps-enter]").forEach(element=>delete element.dataset.cpsEnter);
      hero!.dataset.motion=String(!media.matches);
      if(!media.matches&&typeof IntersectionObserver!=="undefined"){
        observer=new IntersectionObserver(entries=>{
          for(const entry of entries){
            if(!entry.isIntersecting)continue;
            const element=entry.target as HTMLElement;
            observer?.unobserve(element);
            pending.delete(element);
            seen.add(element);
            element.dataset.cpsEnter="true";
          }
        },{threshold:0,rootMargin:"0px 0px 24px 0px"});
      }
      register();
      schedule();
    }
    const mutations=new MutationObserver(records=>{
      // Counter text updates must not trigger expensive gallery measurements.
      if(!records.some(record=>Array.from(record.addedNodes).some(node=>node.nodeType===Node.ELEMENT_NODE)))return;
      register();schedule();
    });
    mutations.observe(root,{childList:true,subtree:true});
    const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule):null;
    resize?.observe(header);
    cards.forEach(card=>resize?.observe(card));
    window.addEventListener("scroll",scroll,{passive:true});
    window.addEventListener("resize",schedule);
    window.visualViewport?.addEventListener("resize",schedule);
    if(media.addEventListener)media.addEventListener("change",preferenceChanged);
    else media.addListener(preferenceChanged);
    scroll();
    preferenceChanged();
    layout();
    return ()=>{
      observer?.disconnect();mutations.disconnect();resize?.disconnect();
      window.removeEventListener("scroll",scroll);
      window.removeEventListener("resize",schedule);
      window.visualViewport?.removeEventListener("resize",schedule);
      if(media.removeEventListener)media.removeEventListener("change",preferenceChanged);
      else media.removeListener(preferenceChanged);
      if(frame)window.cancelAnimationFrame(frame);
      cover?.style.removeProperty("transform");
      delete root.dataset.scrolled;delete stack.dataset.stack;
      root.style.removeProperty("--cps-stack-top");
      hero.dataset.motion="false";
      root.querySelectorAll<HTMLElement>("[data-cps-enter],[data-cps-side]").forEach(element=>{delete element.dataset.cpsEnter;delete element.dataset.cpsSide;});
    };
  },[]);
  return <div ref={anchor} hidden aria-hidden="true"/>;
}
