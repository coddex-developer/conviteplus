"use client";
import Link from "next/link";
import { BrandLogo,useBrandIdentity } from "@/components/brand-logo";
export function HomeBrand(){
  const {name,showName}=useBrandIdentity();
  return <Link href="/" aria-label={name+", início"} className="cp-home-brand"><BrandLogo alt="" width={180} height={72} className="cp-home-brand-image"/>{showName&&<span className="cp-home-brand-name">{name}</span>}</Link>;
}
