"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { DEFAULT_BRAND_NAME, brandNameSchema } from "@/lib/brand-presentation";

export const BRANDING_CHANGED = "conviteplus:branding-changed";

export function useBrandIdentity(){
  const [identity,setIdentity]=useState({name:DEFAULT_BRAND_NAME,showName:false});
  useEffect(()=>{
    const controller=new AbortController();let sequence=0;
    async function load(){const current=++sequence;try{const r=await fetch("/api/public/brand-logo?variant=identity",{cache:"no-store",signal:controller.signal});if(!r.ok)return;const data=await r.json();const name=brandNameSchema.safeParse(data.name);if(!controller.signal.aborted&&current===sequence&&name.success)setIdentity({name:name.data,showName:data.showName===true});}catch{/* Preserve the last known brand. */}}
    const storage=(e:StorageEvent)=>{if(e.key===BRANDING_CHANGED)void load();};
    void load();window.addEventListener(BRANDING_CHANGED,load);window.addEventListener("storage",storage);window.addEventListener("focus",load);
    return()=>{controller.abort();window.removeEventListener(BRANDING_CHANGED,load);window.removeEventListener("storage",storage);window.removeEventListener("focus",load);};
  },[]);
  return identity;
}
export function BrandName(){const {name}=useBrandIdentity();return <>{name}</>;}
export function BrandLogo({ width, height, className, alt = DEFAULT_BRAND_NAME, icon = false }: {
  width: number; height: number; className?: string; alt?: string; icon?: boolean;
}) {
  const [revision, setRevision] = useState("");
  useEffect(() => {
    const refresh = () => setRevision(String(Date.now()));
    const onStorage = (event: StorageEvent) => { if (event.key === BRANDING_CHANGED) refresh(); };
    window.addEventListener(BRANDING_CHANGED, refresh);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => { window.removeEventListener(BRANDING_CHANGED, refresh); window.removeEventListener("storage", onStorage); window.removeEventListener("focus", refresh); };
  }, []);
  const src = "/api/public/brand-logo" + (icon ? "?variant=icon" : "?variant=full") + (revision ? "&v=" + revision : "");
  // Large legacy dimensions describe source resolution, not header height.
  const legacy=width>=240&&height>=240;
  return <Image src={src} width={legacy?144:width} height={legacy?56:height} alt={alt} unoptimized data-brand-logo className={"object-contain "+(className??"")} style={{objectFit:"contain",maxHeight:legacy?56:height,maxWidth:"100%",borderRadius:0,...(legacy?{width:className?.includes("w-15")?60:112,height:56,flexShrink:0}:{})}}/>;
}
