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
  return <Image src={src} width={width} height={height} alt={alt} unoptimized className={"object-contain " + (className ?? "")} />;
}
