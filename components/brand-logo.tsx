"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export const BRANDING_CHANGED = "conviteplus:branding-changed";

export function BrandLogo({ width, height, className, alt = "ConvitePlus", icon = false }: {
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
  return <Image src={src} width={legacy?80:width} height={legacy?40:height} alt={alt} unoptimized data-brand-logo className={"object-contain "+(className??"")} style={{objectFit:"contain",maxHeight:legacy?40:height,maxWidth:"100%",borderRadius:0,...(legacy?{width:className?.includes("w-15")?60:80,height:40,flexShrink:0}:{})}}/>;
}
