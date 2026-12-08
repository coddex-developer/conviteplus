"use client";
import { ControlInput } from "@/components/ui/controls";
import { useCallback,useRef,useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProfilePhotoCrop } from "@/components/organizer/profile-photo-crop";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
export function GuestProfilePhoto() {
 const {account,setAccount}=useGuestSettings();
 const router=useRouter();
 const input=useRef<HTMLInputElement>(null);
 const [file,setFile]=useState<File|null>(null),[photo,setPhoto]=useState(""),[busy,setBusy]=useState(false);
 const close=useCallback(()=>setFile(null),[]);
 async function save(){
  if(!photo||busy)return;
  setBusy(true);
  try {
   const response=await fetch("/api/guest/account/photo",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({photo})});
   const result=await response.json() as {picture?:string;message?:string};
   if(!response.ok||!result.picture)throw new Error(result.message||"Não foi possível salvar a foto.");
   setAccount({...account,googlePicture:result.picture});setPhoto("");window.dispatchEvent(new Event("profile-picture-changed"));router.refresh();toast.success("Foto atualizada");
  }catch(error){toast.error(error instanceof Error?error.message:"Não foi possível salvar a foto.");}finally{setBusy(false);}
 }
 const picture=photo||account.googlePicture;
 return <div className="mb-5 space-y-3 border-b border-app-line pb-5">
 <div className="flex items-center gap-4"><span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft font-semibold text-app-brand-ink">{picture?<Image src={picture} alt="Foto de perfil" fill unoptimized sizes="80px" className="object-cover" referrerPolicy="no-referrer"/>:(account.name||"C").slice(0,1).toUpperCase()}</span><div><Button type="button" variant="outline" disabled={busy} onClick={()=>input.current?.click()}>Alterar foto</Button><p className="mt-2 text-xs text-app-ink-muted">A mesma foto é usada nos perfis com e-mail verificado em comum.</p></div></div>
 <ControlInput ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event=>{const chosen=event.currentTarget.files?.[0];event.currentTarget.value="";if(!chosen)return;if(!["image/jpeg","image/png","image/webp"].includes(chosen.type)||!chosen.size||chosen.size>15*1024*1024){toast.error("Escolha JPG, PNG ou WebP de até 15 MB.");return;}setFile(chosen);}}/>
 {file&&<ProfilePhotoCrop file={file} onClose={close} onApply={setPhoto}/>}
 {photo&&<div className="flex flex-wrap gap-2"><Button type="button" disabled={busy} onClick={()=>void save()}>{busy?"Salvando...":"Salvar foto"}</Button><Button type="button" variant="ghost" disabled={busy} onClick={()=>setPhoto("")}>Cancelar</Button></div>}
 </div>;
}
