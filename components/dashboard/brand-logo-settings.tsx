"use client";
import {useEffect,useRef,useState} from "react";
import Image from "next/image";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {ControlInput,ControlSelect} from "@/components/ui/controls";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import {BRANDING_CHANGED,BrandLogo} from "@/components/brand-logo";
import {shapes,defaults,geometry,factor,normalizePresentation,OPAQUE_LOGO_BACKGROUND,BRAND_PREVIEW_COLORS,type Presentation} from "@/lib/brand-presentation";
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


const names:Record<Presentation["shape"],string>={original:"Original",circle:"Circular",square:"Quadrada",rounded:"Arredondada",rectangle:"Retangular",pill:"Cápsula"};
const sizes:Record<Presentation["size"],string>={small:"Pequena",normal:"Padrão",large:"Grande"};
function Preview({p,src,dimensions,max=120}:{p:Presentation;src:string;dimensions:{w:number;h:number};max?:number}){
  const g=geometry(p,dimensions.w,dimensions.h,max);
  return <div className="relative shrink-0 overflow-hidden" style={{width:g.w,height:g.h}}><div className="relative overflow-hidden" style={{width:g.w,height:g.h,borderRadius:g.r,background:p.background,transform:"scale("+factor(p.size)+")"}}><Image src={src} alt="Prévia da logo" width={Math.max(1,Math.round(g.iw))} height={Math.max(1,Math.round(g.ih))} unoptimized className="absolute max-w-none" style={{width:g.iw,height:g.ih,left:g.x,top:g.y}}/></div></div>;
}
export function BrandLogoSettings(){
  const {confirmAction,confirmationDialog}=useConfirmAction();
  const input=useRef<HTMLInputElement>(null);
  const [saved,setSaved]=useState<Presentation>({...defaults}),[draft,setDraft]=useState<Presentation>({...defaults});
  const [selected,setSelected]=useState(""),[revision,setRevision]=useState(""),[dimensions,setDimensions]=useState({w:720,h:720});
  const [busy,setBusy]=useState(false),[open,setOpen]=useState(false),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
  const [tab,setTab]=useState("format"),[area,setArea]=useState("header"),[dark,setDark]=useState(false),[desktop,setDesktop]=useState(false);
  const src=selected||"/api/public/brand-logo?variant=original"+(revision?"&v="+revision:"");
  const changed=!!selected||JSON.stringify(draft)!==JSON.stringify(saved);
  async function load(){setLoading(true);setFailed(false);try{const r=await fetch("/api/admin/branding",{cache:"no-store"});if(!r.ok)throw Error("Não foi possível consultar a marca.");const data=await r.json();const p=normalizePresentation(data.presentation);setSaved(p);setDraft(p);}catch(e){setFailed(true);toast.error(e instanceof Error?e.message:"Não foi possível consultar a marca.");}finally{setLoading(false);}}
  useEffect(()=>{const timer=window.setTimeout(()=>void load(),0);return()=>window.clearTimeout(timer);},[]);
  useEffect(()=>{let active=true;const img=new window.Image();img.onload=()=>{if(active&&img.naturalWidth&&img.naturalHeight)setDimensions({w:img.naturalWidth,h:img.naturalHeight});};img.src=src;return()=>{active=false;};},[src]);
  function change<K extends keyof Presentation>(key:K,value:Presentation[K]){setDraft(p=>({...p,[key]:value}));}
  async function close(){if(busy)return;if(changed&&!await confirmAction("Descartar ajustes não aplicados?",{title:"Descartar alterações?",confirmLabel:"Descartar"}))return;setSelected("");setDraft({...saved});setOpen(false);}
  async function choose(file:File){setBusy(true);try{setSelected(await normalizeLogo(file));}catch(e){toast.error(e instanceof Error?e.message:"Imagem inválida.");}finally{setBusy(false);}}
  async function save(reset=false){if(busy||loading||failed)return;if(reset&&!await confirmAction("Restaurar a imagem e todos os ajustes originais?",{title:"Restaurar identidade visual?",confirmLabel:"Restaurar padrão"}))return;setBusy(true);try{const r=await fetch("/api/admin/branding",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(reset?{reset:true}:{presentation:draft,...(selected?{logo:selected}:{})})});const data=await r.json();if(!r.ok)throw Error(data.message??"Não foi possível salvar.");const p=normalizePresentation(data.presentation);setSaved(p);setDraft(p);setSelected("");setOpen(false);const v=String(Date.now());setRevision(v);window.dispatchEvent(new Event(BRANDING_CHANGED));try{localStorage.setItem(BRANDING_CHANGED,v);}catch{}toast.success(data.message);}catch(e){toast.error(e instanceof Error?e.message:"Não foi possível salvar.");}finally{setBusy(false);}}
  const slider=(label:string,key:"zoom"|"x"|"y"|"radius",min:number,max:number)=><label className="grid gap-1 text-sm"><span className="flex justify-between">{label}<small>{draft[key]}%</small></span><ControlInput type="range" min={min} max={max} value={draft[key]} onChange={e=>change(key,Number(e.currentTarget.value))}/></label>;
  return <section className="rounded-app-xl border border-app-line bg-app-surface p-4">
    <div className="flex items-center gap-3"><div className="grid size-20 shrink-0 place-items-center rounded-app-lg bg-app-surface-muted"><BrandLogo width={64} height={64} className="size-16"/></div><div><h2 className="font-heading font-semibold">Identidade da plataforma</h2><p className="text-sm">{saved.name}</p><p className="text-sm text-app-ink-muted">{loading?"Carregando…":names[saved.shape]+" · "+sizes[saved.size]}</p><p className="text-xs text-app-ink-muted">Identidade global</p></div></div>
    <div className="mt-4 flex justify-end border-t border-app-line pt-3">{failed?<Button type="button" variant="outline" onClick={()=>void load()}>Tentar novamente</Button>:<Button type="button" variant="outline" disabled={loading||busy} onClick={()=>{setDraft({...saved});setSelected("");setTab("format");setOpen(true);}}>Personalizar identidade visual</Button>}</div>
    <Dialog open={open} onOpenChange={v=>{if(!v)void close();}}><DialogContent showCloseButton={false} className="!flex max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-hidden !p-0 sm:max-w-xl">
      <DialogHeader className="shrink-0 px-4 pt-4"><DialogTitle>Personalizar identidade visual</DialogTitle><DialogDescription>Uma marca global, sem alterar a estrutura dos painéis.</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-2"><label className="grid gap-1 text-sm">Nome da plataforma<ControlInput value={draft.name??defaults.name??""} maxLength={60} onChange={e=>change("name",e.currentTarget.value)}/></label><label className="flex items-center gap-2 text-sm"><ControlInput type="checkbox" checked={draft.showName??false} onChange={e=>change("showName",e.currentTarget.checked)}/>Mostrar o nome ao lado da logo na página inicial</label>
        <div className="grid grid-cols-3 gap-1 rounded-app-lg bg-app-surface-muted p-1">{[["image","Imagem"],["format","Formato"],["adjust","Ajustes"]].map(([id,label])=><Button key={id} type="button" size="sm" variant={tab===id?"default":"ghost"} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</Button>)}</div>
        <div className="grid min-h-32 place-items-center rounded-app-lg border border-app-line bg-app-surface-muted p-3"><Preview p={draft} src={src} dimensions={dimensions}/></div>
        {tab==="image"&&<div className="grid gap-2"><ControlInput ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void choose(file);}}/><Button type="button" variant="outline" disabled={busy} onClick={()=>input.current?.click()}>Selecionar imagem</Button>{selected&&<Button type="button" variant="ghost" onClick={()=>setSelected("")}>Usar imagem atual</Button>}<p className="text-xs text-app-ink-muted">PNG, JPG ou WebP, até 10 MB. A imagem original preparada é preservada.</p></div>}
        {tab==="format"&&<div className="space-y-3"><div className="grid grid-cols-3 gap-1">{shapes.map(shape=><Button key={shape} type="button" variant={draft.shape===shape?"default":"outline"} aria-pressed={draft.shape===shape} className="h-auto min-h-14 flex-col px-1 py-2 text-xs" onClick={()=>setDraft(p=>({...p,shape,radius:shape==="rounded"?(p.radius||20):p.radius}))}><span className="block border-2 border-current" style={{height:18,width:shape==="rectangle"||shape==="pill"?36:18,borderRadius:shape==="circle"||shape==="pill"?"999px":shape==="rounded"?6:0}}/>{names[shape]}</Button>)}</div><label className="grid gap-1 text-sm">Tamanho<ControlSelect value={draft.size} onChange={e=>change("size",e.currentTarget.value as Presentation["size"])}>{Object.entries(sizes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</ControlSelect></label></div>}
        {tab==="adjust"&&<div className="grid gap-2"><label className="grid gap-1 text-sm">Enquadramento<ControlSelect value={draft.fit} onChange={e=>change("fit",e.currentTarget.value as Presentation["fit"])}><option value="contain">Imagem inteira</option><option value="cover">Preencher com recorte</option></ControlSelect></label>{slider("Zoom","zoom",100,200)}{slider("Posição horizontal","x",0,100)}{slider("Posição vertical","y",0,100)}{(draft.shape==="rounded"||draft.shape==="original")&&slider("Arredondamento","radius",0,50)}<label className="flex items-center gap-2 text-sm"><ControlInput type="checkbox" checked={draft.background==="transparent"} onChange={e=>change("background",e.currentTarget.checked?"transparent":OPAQUE_LOGO_BACKGROUND)}/>Fundo transparente</label>{draft.background!=="transparent"&&<ControlInput type="color" aria-label="Cor de fundo" value={draft.background} onChange={e=>change("background",e.currentTarget.value)}/>}</div>}
        <div className="space-y-2 border-t border-app-line pt-3"><h3 className="text-sm font-semibold">Prévia de aplicação</h3><div className="flex flex-wrap gap-1"><ControlSelect aria-label="Área" value={area} onChange={e=>setArea(e.currentTarget.value)} className="min-w-0 flex-1"><option value="header">Cabeçalho</option><option value="dashboard">Dashboard</option><option value="footer">Rodapé</option></ControlSelect><Button type="button" size="sm" variant="outline" onClick={()=>setDesktop(v=>!v)}>{desktop?"Desktop":"Celular"}</Button><Button type="button" size="sm" variant="outline" onClick={()=>setDark(v=>!v)}>{dark?"Escuro":"Claro"}</Button></div><div className={"mx-auto overflow-hidden rounded-app-lg border border-app-line "+(desktop?"w-full":"max-w-xs")} style={dark?BRAND_PREVIEW_COLORS.dark:BRAND_PREVIEW_COLORS.light}>{area==="dashboard"?<><div className="flex h-14 items-center justify-between border-b border-app-line px-3 text-xs"><span>☰　Meus eventos</span><span>Notificações　●</span></div><div className="flex items-center gap-2 p-3"><Preview p={draft} src={src} dimensions={dimensions} max={36}/><span className="text-xs font-semibold">{draft.name}</span></div></>:<div className={"flex items-center justify-between gap-2 px-3 "+(area==="footer"?"min-h-20":"min-h-[88px]")}><Preview p={draft} src={src} dimensions={dimensions} max={area==="footer"?64:72}/>{area==="header"&&draft.showName&&<span className="min-w-0 truncate text-xs font-semibold">{draft.name}</span>}<span className="text-xs">{area==="footer"?"Privacidade · Suporte":"☰"}</span></div>}</div></div>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={()=>void save(true)}>Restaurar padrão</Button>
      </div><div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-app-line px-4 py-3"><Button type="button" variant="outline" disabled={busy} onClick={()=>void close()}>Cancelar</Button><Button type="button" disabled={busy||!changed||!draft.name?.trim()} onClick={()=>void save()}>{busy?"Salvando…":"Aplicar em todo o sistema"}</Button></div>
    </DialogContent></Dialog>{confirmationDialog}
  </section>;
}
