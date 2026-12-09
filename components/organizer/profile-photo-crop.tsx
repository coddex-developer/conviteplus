"use client";
import { ControlInput } from "@/components/ui/controls";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

type Crop = { x: number; y: number; side: number };
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
export function ProfilePhotoCrop({ file, onClose, onApply }: { file: File; onClose: () => void; onApply: (photo: string) => void }) {
  const [source, setSource] = useState("");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, side: 0 });
  const img = useRef<HTMLImageElement | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop; resize: boolean } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    const picture = new window.Image();
    let live = true;
    picture.onload = () => {
      if (!live) return;
      const w = picture.naturalWidth, h = picture.naturalHeight, side = Math.min(w, h) * .8;
      img.current = picture;
      setSize({ w, h }); setCrop({ x: (w - side) / 2, y: (h - side) / 2, side }); setSource(url);
    };
    picture.onerror = () => { if (live) { toast.error("Não foi possível abrir a foto. Escolha JPG, PNG ou WebP."); onClose(); } };
    picture.src = url;
    return () => { live = false; URL.revokeObjectURL(url); };
  }, [file, onClose]);
  function begin(e: PointerEvent<HTMLElement>, resize = false) {
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop, resize };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const start = drag.current, rect = frame.current?.getBoundingClientRect();
    if (!start || !rect || !size.w) return;
    const dx = (e.clientX - start.x) * size.w / rect.width, dy = (e.clientY - start.y) * size.h / rect.height;
    if (start.resize) {
      const max = Math.min(size.w - start.crop.x, size.h - start.crop.y);
      setCrop({ ...start.crop, side: clamp(start.crop.side + (dx + dy) / 2, Math.min(Math.min(size.w,size.h) * .15,max), max) });
    } else setCrop({ ...start.crop, x: clamp(start.crop.x + dx, 0, size.w - start.crop.side), y: clamp(start.crop.y + dy, 0, size.h - start.crop.side) });
  }
  function resize(side: number) {
    setCrop(c => ({ side, x: clamp(c.x + (c.side - side)/2,0,size.w-side), y: clamp(c.y + (c.side - side)/2,0,size.h-side) }));
  }
  function apply() {
    if (!img.current || !crop.side) return;
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) { toast.error("Não foi possível recortar a foto."); return; }
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0,0,512,512);
    ctx.drawImage(img.current,crop.x,crop.y,crop.side,crop.side,0,0,512,512);
    onApply(canvas.toDataURL("image/jpeg", .88)); onClose();
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto">
      <DialogHeader><DialogTitle>Recortar foto de perfil</DialogTitle><DialogDescription>Mova o quadrado sobre a foto e ajuste seu tamanho.</DialogDescription></DialogHeader>
      {source && size.w > 0 ? <>
        <div className="grid place-items-center rounded-app-xl bg-app-surface-muted p-2">
          <div ref={frame} className="relative overflow-hidden select-none" style={{ aspectRatio: size.w / size.h, width: "min(100%, " + Math.min(420, 300 * size.w / size.h) + "px)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={source} alt="Foto original para recorte" draggable={false} className="block h-full w-full" />
            <div role="group" aria-label="Área de seleção do recorte" tabIndex={0} onPointerDown={e => begin(e)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onKeyDown={e => { const step = Math.max(1,crop.side / 20); const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0; const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0; if(dx || dy){ e.preventDefault(); setCrop(c => ({ ...c,x:clamp(c.x+dx,0,size.w-c.side),y:clamp(c.y+dy,0,size.h-c.side) })); } }} className="absolute touch-none cursor-move border-2 border-white outline-offset-2" style={{ left: crop.x/size.w*100+"%", top:crop.y/size.h*100+"%", width:crop.side/size.w*100+"%", height:crop.side/size.h*100+"%", boxShadow:"0 0 0 2000px rgba(0,0,0,.58)" }}>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">{Array.from({length:9},(_,i)=><span key={i} className="border border-white/20" />)}</div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border border-dashed border-white/80" />
              <span aria-hidden="true" onPointerDown={e=>begin(e,true)} className="absolute -bottom-1 -right-1 grid size-7 touch-none cursor-nwse-resize place-items-end"><span className="size-3 rounded-sm border border-black/40 bg-white" /></span>
            </div>
          </div>
        </div>
        <label className="grid gap-2 text-sm font-medium">Tamanho do recorte<ControlInput type="range" min={Math.min(size.w,size.h)*.15} max={Math.min(size.w,size.h)} step={Math.min(size.w,size.h)/100} value={crop.side} onChange={e=>resize(Number(e.target.value))} /></label>
      </> : <p className="text-sm text-app-ink-muted">Abrindo foto…</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="button" disabled={!source} onClick={apply}>Confirmar recorte</Button></div>
    </DialogContent>
  </Dialog>;
}
