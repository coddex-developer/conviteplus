"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { isValidBrazilianMobile } from "@/lib/phone";

import { ProfilePhotoCrop } from "@/components/organizer/profile-photo-crop";

export function OrganizerProfileForm({ name, phone = "", picture = "" }: { name: string; phone?: string; picture?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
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
    <form onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft text-xl font-semibold text-app-brand-ink">{photo || savedPicture ? <Image src={photo || savedPicture} alt="Prévia da foto de perfil" fill unoptimized sizes="80px" className="object-cover" referrerPolicy="no-referrer" /> : name.trim().slice(0,1).toUpperCase()}</span>
        <div className="grid gap-2"><Button type="button" variant="outline" disabled={pending} onClick={()=>input.current?.click()}>Alterar foto</Button>{photo && <Button type="button" variant="ghost" disabled={pending} onClick={()=>setPhoto("")}>Desfazer alteração</Button>}</div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event=>{const selected=event.currentTarget.files?.[0]; event.currentTarget.value=""; if(!selected)return; if(!["image/jpeg","image/png","image/webp"].includes(selected.type)||selected.size>15*1024*1024||!selected.size){toast.error("Escolha JPG, PNG ou WebP de até 15 MB.");return;} setFile(selected);}} />
      </div>
      {file && <ProfilePhotoCrop file={file} onClose={closeCrop} onApply={setPhoto} />}
      <Field htmlFor="organizer-own-name" label="Nome" required>
        <Input id="organizer-own-name" name="name" required minLength={2} maxLength={100} defaultValue={name} className="h-11" />
      </Field>
      <Field htmlFor="organizer-own-phone" label="Celular / WhatsApp (opcional)">
        <BrazilianPhoneInput id="organizer-own-phone" name="phone" mobileOnly autoComplete="tel-national" placeholder="(99) 9 9999-9999" value={contactPhone} onChange={setContactPhone} disabled={pending} className="h-11 w-full rounded-app-lg border border-app-line bg-app-surface px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-app-ring" />
      </Field>
      <p className="text-xs text-app-ink-muted">Informe um celular brasileiro com DDD e nove dígitos. O número fica privado até você autorizar o suporte por WhatsApp nos convites. Ao alterar o número, a autorização anterior é cancelada.</p>
      <Button type="submit" disabled={pending} aria-busy={pending} className="min-h-11">Salvar perfil</Button>
    </form>
  );
}
