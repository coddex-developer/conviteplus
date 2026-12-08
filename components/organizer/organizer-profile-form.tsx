"use client";

import { ControlInput } from "@/components/ui/controls";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { AppInput } from "@/components/ui/foundation/fields";
import { AppButton } from "@/components/ui/foundation/app-button";
import foundation from "@/components/ui/foundation/foundation-styles";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { isValidBrazilianMobile } from "@/lib/phone";

import { ProfilePhotoCrop } from "@/components/organizer/profile-photo-crop";

export function OrganizerProfileForm({ name, phone = "", picture = "", candidate = false }: { name: string; phone?: string; picture?: string; candidate?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [nameError,setNameError]=useState("");
  const [phoneError,setPhoneError]=useState("");
  const [contactPhone, setContactPhone] = useState(phone);
  const [file, setFile] = useState<File | null>(null);
  const [photo, setPhoto] = useState("");
  const [savedPicture, setSavedPicture] = useState(picture);
  const input = useRef<HTMLInputElement>(null);
  const closeCrop = useCallback(() => setFile(null), []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const currentName = form.get("name");
    const currentPhone = String(form.get("phone") ?? "");
    if(candidate){
      const value=String(currentName??"").trim();
      const invalidName=value.length<2||value.length>100;
      const invalidPhone=Boolean(currentPhone&&!isValidBrazilianMobile(currentPhone));
      setNameError(invalidName?"Informe um nome de 2 a 100 caracteres.":"");
      setPhoneError(invalidPhone?"Informe um celular brasileiro válido com DDD.":"");
      if(invalidName||invalidPhone){toast.error("Revise os campos indicados.");return;}
    }
    if (currentPhone && !isValidBrazilianMobile(currentPhone)) {
      toast.error("Informe um celular válido com DDD: (99) 9 9999-9999.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/organizador/conta", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: currentName, phone: currentPhone, ...(photo ? { photo } : {}) }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const data = await response.json() as { message?: string; picture?: string };
      if (!response.ok) throw new Error(data.message ?? "Não foi possível salvar.");
      if (data.picture) { setSavedPicture(data.picture); setPhoto(""); }
      toast.success("Conta atualizada");
      window.dispatchEvent(new Event("profile-picture-changed"));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate={candidate} data-profile-foundation={candidate?"true":undefined} data-theme={candidate?"light":undefined} className={candidate?[foundation.scope,foundation.stack,foundation.profilePilot].join(" "):"space-y-4"}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft text-xl font-semibold text-app-brand-ink">{photo || savedPicture ? <Image src={photo || savedPicture} alt="Prévia da foto de perfil" fill unoptimized sizes="80px" className="object-cover" referrerPolicy="no-referrer" /> : name.trim().slice(0,1).toUpperCase()}</span>
        <div className="grid gap-2">{candidate?<><AppButton variant="secondary" disabled={pending} onClick={()=>input.current?.click()}>Alterar foto</AppButton>{photo&&<AppButton variant="secondary" disabled={pending} onClick={()=>setPhoto("")}>Desfazer alteração</AppButton>}<p className={foundation.subtitle}>JPG, PNG ou WebP · até 15 MB. Ajuste o recorte antes de salvar.</p></>:<><Button type="button" variant="outline" disabled={pending} onClick={()=>input.current?.click()}>Alterar foto</Button>{photo && <Button type="button" variant="ghost" disabled={pending} onClick={()=>setPhoto("")}>Desfazer alteração</Button>}</>}</div>
        <ControlInput aria-label="Selecionar foto de perfil" ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event=>{const selected=event.currentTarget.files?.[0]; event.currentTarget.value=""; if(!selected)return; if(!["image/jpeg","image/png","image/webp"].includes(selected.type)||selected.size>15*1024*1024||!selected.size){toast.error("Escolha JPG, PNG ou WebP de até 15 MB.");return;} setFile(selected);}} />
      </div>
      {file && <ProfilePhotoCrop file={file} onClose={closeCrop} onApply={setPhoto} />}
      {candidate?<><AppInput id="organizer-own-name" label="Nome" name="name" required minLength={2} maxLength={100} defaultValue={name} autoComplete="name" disabled={pending} error={nameError||undefined} onChange={()=>setNameError("")}/>
       <div className={foundation.field}><label htmlFor="organizer-own-phone" className={foundation.label}>Celular / WhatsApp (opcional)</label><BrazilianPhoneInput id="organizer-own-phone" name="phone" mobileOnly autoComplete="tel-national" placeholder="(99) 9 9999-9999" value={contactPhone} onChange={value=>{setContactPhone(value);setPhoneError("");}} disabled={pending} aria-invalid={Boolean(phoneError)} aria-describedby={phoneError?"organizer-own-phone-error":"organizer-own-phone-hint"} className={foundation.control}/>{phoneError&&<p id="organizer-own-phone-error" className={foundation.error}>{phoneError}</p>}<p id="organizer-own-phone-hint" className={foundation.hint}>DDD e nove dígitos.</p></div></>:<>
      <Field htmlFor="organizer-own-name" label="Nome" required>
        <Input id="organizer-own-name" name="name" required minLength={2} maxLength={100} defaultValue={name} className="h-11" />
      </Field>
      <Field htmlFor="organizer-own-phone" label="Celular / WhatsApp (opcional)">
        <BrazilianPhoneInput id="organizer-own-phone" name="phone" mobileOnly autoComplete="tel-national" placeholder="(99) 9 9999-9999" value={contactPhone} onChange={setContactPhone} disabled={pending} className="h-11 w-full rounded-app-lg border border-app-line bg-app-surface px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-app-ring" />
      </Field>
      </>}
      <p className="text-xs text-app-ink-muted">Informe um celular brasileiro com DDD e nove dígitos. O número fica privado até você autorizar o suporte por WhatsApp nos convites. Ao alterar o número, a autorização anterior é cancelada.</p>
      {candidate?<AppButton type="submit" loading={pending}>Salvar perfil</AppButton>:<Button type="submit" disabled={pending} aria-busy={pending} className="min-h-11">Salvar perfil</Button>}
    </form>
  );
}
