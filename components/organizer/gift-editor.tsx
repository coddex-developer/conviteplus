"use client";

import { ControlButton, ControlInput, ControlTextarea } from "@/components/ui/controls";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GiftTypeIcon } from "@/components/gift-type-icon";
import { uploadCover } from "@/lib/studio-local-cover";
import { validPixCopyPaste } from "@/lib/gift-pix";

export type GiftDraft = { id?: string; name: string; description: string; quantity: number; url: string; image: string; kind?: "physical" | "pix"; pixKey?: string; pixQr?: string; pixCopyPaste?: string; suggestedAmount?: number; reserved?: number; received?: number };

export function GiftEditor({ item, onClose, onSave }: { item?: GiftDraft; onClose: () => void; onSave: (value: GiftDraft) => void | Promise<boolean> }) {
  const id = useId();
  const [kind,setKind]=useState<"physical"|"pix">(item?.kind??"physical");
  const [name,setName]=useState(item?.name??"");
  const [description,setDescription]=useState(item?.description??"");
  const [quantity,setQuantity]=useState(item?.quantity??1);
  const [url,setUrl]=useState(item?.url??"");
  const [image,setImage]=useState(item?.image??"");
  const [pixKey,setPixKey]=useState(item?.pixKey??"");
  const [pixQr,setPixQr]=useState(item?.pixQr??"");
  const [pixCopyPaste,setPixCopyPaste]=useState(item?.pixCopyPaste??"");
  const [amount,setAmount]=useState(item?.suggestedAmount?String(item.suggestedAmount/100):"");
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [progress,setProgress]=useState(0);
  const minimum=Math.max(1,(item?.reserved??0)+(item?.received??0));
  const input="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3 py-2 text-base";
  const validUrl=(value:string)=>!value||(/^https:\/\//i.test(value)&&value.length<=1024&&(()=>{try{return new URL(value).protocol==="https:"}catch{return false}})());
  async function save() {
    if(busy)return;
    setError("");
    const cents=amount.trim()?Math.round(Number(amount.replace(",","."))*100):0;
    if(name.trim().length<2){setError("Informe um nome com pelo menos 2 caracteres.");return;}
    if(kind==="physical"&&(!Number.isInteger(quantity)||quantity<minimum||quantity>100||!validUrl(url)||!validUrl(image))){setError("Confira a quantidade e os links HTTPS.");return;}
    if(kind==="pix"&&(!pixKey.trim()&&!pixQr&&!pixCopyPaste.trim()&&!file||!Number.isFinite(cents)||cents<0||cents>100000000||!validUrl(pixQr)||pixCopyPaste.trim()&&!validPixCopyPaste(pixCopyPaste.trim()))){setError("Informe uma chave, QR Code ou código Pix válido e confira o valor.");return;}
    setBusy(true);
    try {
      const uploaded=file?await uploadCover(file,setProgress):null;
      const gift:GiftDraft={...item,name:name.trim(),description:description.trim(),kind,quantity:kind==="pix"?1:quantity,url:kind==="physical"?url.trim():"",image:kind==="physical"?(uploaded??image.trim()):"",pixKey:kind==="pix"?pixKey.trim():"",pixQr:kind==="pix"?(uploaded??pixQr.trim()):"",pixCopyPaste:kind==="pix"?pixCopyPaste.trim():"",suggestedAmount:kind==="pix"?cents:0};
      if(await onSave(gift)!==false)onClose();else setError("Não foi possível salvar. Confira os dados e tente novamente.");
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");}finally{setBusy(false);}
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
    <DialogContent className="gift-editor-dialog" showCloseButton={!busy}>
      <DialogHeader className="pr-8"><DialogTitle>{item?"Editar presente":"Adicionar presente"}</DialogTitle><DialogDescription>Escolha o tipo e preencha os dados que seus convidados verão.</DialogDescription></DialogHeader>
      <div className="grid grid-cols-2 gap-2">
        {(["physical","pix"] as const).map(type=><ControlButton key={type} type="button" disabled={!!item||busy} aria-pressed={kind===type} onClick={()=>{setKind(type);setFile(null);setError("")}} className={`grid justify-items-center gap-2 rounded-xl border p-3 text-center text-sm font-semibold ${kind===type?"border-app-brand bg-app-brand-soft":"border-app-line"}`}><GiftTypeIcon kind={type} className="size-7"/>{type==="pix"?"Presente via Pix":"Presente físico"}</ControlButton>)}
      </div>
      <div className="grid gap-3">
        <label htmlFor={id+"name"} className="grid gap-1 font-medium">{kind==="pix"?"Título da contribuição":"Nome do presente"}<ControlInput id={id+"name"} className={input} value={name} maxLength={100} onChange={e=>setName(e.target.value)} placeholder={kind==="pix"?"Ex.: Lua de mel":"Ex.: Jogo de panelas"}/></label>
        <label className="grid gap-1 font-medium">Descrição (opcional)<ControlTextarea className={input} rows={2} value={description} maxLength={300} onChange={e=>setDescription(e.target.value)}/></label>
        {kind==="physical"?<>
          <label className="grid gap-1 font-medium">Quantidade<ControlInput className={input} type="number" min={minimum} max={100} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label>
          <label className="grid gap-1 font-medium">Link da loja (opcional)<ControlInput className={input} type="url" placeholder="https://..." value={url} maxLength={1024} onChange={e=>setUrl(e.target.value)}/></label>
          <label className="grid gap-1 font-medium">Link da imagem (opcional)<ControlInput className={input} type="url" placeholder="https://..." value={image} maxLength={1024} onChange={e=>setImage(e.target.value)}/></label>
        </>:<>
          <p className="rounded-xl bg-app-surface-muted p-3 text-xs leading-5 text-app-ink-muted">O Pix é pago diretamente na sua conta. Os dados serão exibidos aos convidados com acesso à lista. Prefira uma chave aleatória e confira o recebedor antes de compartilhar.</p>
          <label className="grid gap-1 font-medium">Chave Pix<ControlInput className={input} value={pixKey} maxLength={100} onChange={e=>setPixKey(e.target.value)} placeholder="Chave aleatória, e-mail ou telefone"/></label>
          <label className="grid gap-1 font-medium">Pix copia e cola (opcional)<ControlTextarea className={input} rows={2} value={pixCopyPaste} maxLength={512} onChange={e=>setPixCopyPaste(e.target.value)} placeholder="Cole o código gerado pelo banco"/></label>
          <label className="grid gap-1 font-medium">Valor sugerido em R$ (opcional)<ControlInput className={input} inputMode="decimal" value={amount} maxLength={12} onChange={e=>setAmount(e.target.value)} placeholder="Ex.: 50,00"/></label>
          <label className="grid gap-1 font-medium">Link do QR Code (opcional)<ControlInput className={input} type="url" value={pixQr} maxLength={1024} onChange={e=>setPixQr(e.target.value)} placeholder="https://..."/></label>
        </>}
        <label className="grid gap-1 font-medium">{kind==="pix"?"Enviar QR Code do banco":"Enviar foto do presente"} (opcional)<ControlInput type="file" accept="image/jpeg,image/png,image/webp" className="w-full text-sm" disabled={busy} onChange={e=>setFile(e.target.files?.[0]??null)}/><small className="font-normal text-app-ink-muted">JPG, PNG ou WebP · até 5 MB. {kind==="pix"?"Use um QR Code Pix gerado pelo seu banco.":""}</small></label>
        {busy&&file&&<p role="status">Enviando imagem · {progress}%</p>}
        {error&&<p role="alert" className="text-sm text-app-ink">{error}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="button" disabled={busy} onClick={()=>void save()}>{busy?"Salvando…":"Salvar presente"}</Button></div>
    </DialogContent>
  </Dialog>;
}

export function giftPayload(gift:GiftDraft) {return {name:gift.name,description:gift.description,quantity:gift.quantity,url:gift.url,image:gift.image,kind:gift.kind??"physical",pixKey:gift.pixKey??"",pixQr:gift.pixQr??"",pixCopyPaste:gift.pixCopyPaste??"",suggestedAmount:gift.suggestedAmount??0};}
