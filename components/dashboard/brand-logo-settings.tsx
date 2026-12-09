"use client";
import { ControlInput } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";

import { useRef, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BRANDING_CHANGED, BrandLogo } from "@/components/brand-logo";

async function normalizeLogo(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) throw new Error("Selecione PNG, JPG ou WebP de até 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Imagem inválida.");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem.");
    let max = 1024;
    while (max >= 256) {
      const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/png");
      if (data.length <= 900000) return data;
      max = Math.floor(max * .75);
    }
    throw new Error("A imagem continua muito grande. Escolha uma logo mais simples.");
  } finally { URL.revokeObjectURL(url); }
}

export function BrandLogoSettings() {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);

  async function choose(file: File) {
    setBusy(true);
    try { setSelected(await normalizeLogo(file)); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível abrir a imagem."); }
    finally { setBusy(false); }
  }

  async function save(reset = false) {
    if (busy || (reset && !(await confirmAction("Restaurar a logo original em toda a plataforma?",{title:"Restaurar identidade visual?",confirmLabel:"Restaurar logo"})))) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/branding", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { reset: true } : { logo: selected }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar a logo.");
      setSelected("");
      window.dispatchEvent(new Event(BRANDING_CHANGED));
      try { localStorage.setItem(BRANDING_CHANGED, String(Date.now())); } catch {}
      toast.success(result.message ?? "Identidade visual atualizada.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar a logo."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-4 sm:p-6">
    <div>
      <h2 className="font-heading text-lg font-semibold">Logo da plataforma</h2>
      <p className="mt-1 text-sm text-app-ink-muted">Uma única imagem para as páginas públicas, acessos, painéis, e-mails e ícone do navegador. As imagens dos convites e fotos de perfil não são alteradas.</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid min-h-36 place-items-center rounded-app-lg border border-app-line bg-app-surface-muted p-4">
        {selected ? <Image src={selected} width={240} height={120} alt="Prévia da nova logo" unoptimized className="h-24 w-full object-contain" /> : <BrandLogo width={240} height={120} className="h-24 w-full" />}
      </div>
      <div className="grid min-h-36 place-items-center rounded-app-lg border border-app-line bg-app-surface p-4">
        <div className="flex items-center gap-3">
          {selected ? <Image src={selected} width={48} height={48} alt="Prévia do ícone" unoptimized className="size-12 object-contain" /> : <BrandLogo width={48} height={48} icon className="size-12" />}
          <span className="font-heading font-semibold">ConvitePlus</span>
        </div>
      </div>
    </div>
    <ControlInput ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void choose(file); }} />
    <p className="text-xs text-app-ink-muted">PNG transparente recomendado. A proporção original será mantida.</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>Selecionar logo</Button>
      <Button type="button" disabled={busy || !selected} onClick={() => void save()}>Aplicar em todo o sistema</Button>
      {selected && <Button type="button" variant="ghost" disabled={busy} onClick={() => setSelected("")}>Cancelar seleção</Button>}
      <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(true)}>Restaurar padrão</Button>
    </div>
  {confirmationDialog}
  </section>;
}
