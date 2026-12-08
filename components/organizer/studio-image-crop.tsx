"use client";

import "@/components/ui/fixed-surfaces.css";
import { ControlInput } from "@/components/ui/controls";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";

const ratios = [
  { id: "vertical", label: "Vertical", ratio: 3 / 4 },
  { id: "horizontal", label: "Horizontal", ratio: 16 / 9 },
  { id: "square", label: "Quadrado", ratio: 1 },
] as const;

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function StudioImageCrop({ file, onClose, onApply }: {
  file: File | string;
  onClose: () => void;
  onApply: (dataUrl: string) => Promise<void>;
}) {
  const [source, setSource] = useState("");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [format, setFormat] = useState<(typeof ratios)[number]["id"]>("vertical");
  const [zoom, setZoom] = useState(100);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const image = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ id: number; clientX: number; clientY: number; left: number; top: number; travelX: number; travelY: number } | null>(null);
  const ratio = ratios.find(item => item.id === format)!.ratio;

  useEffect(() => {
    const owned = typeof file !== "string";
    const url = typeof file === "string" ? file : URL.createObjectURL(file);
    let active = true;
    const picture = new window.Image();
    if (!owned && /^https?:\/\//i.test(url)) picture.crossOrigin = "anonymous";
    picture.onload = () => {
      if (!active) return;
      if (!picture.naturalWidth || !picture.naturalHeight) { setFailed(true); return; }
      image.current = picture;
      const aspect = picture.naturalWidth / picture.naturalHeight;
      setFormat(aspect > 1.08 ? "horizontal" : aspect < 0.92 ? "vertical" : "square");
      setSource(url);
      setSize({ width: picture.naturalWidth, height: picture.naturalHeight });
    };
    picture.onerror = () => { if (active) setFailed(true); };
    picture.src = url;
    return () => { active = false; picture.onload = null; picture.onerror = null; image.current = null; if (owned) URL.revokeObjectURL(url); };
  }, [file]);

  const width = Math.min(size.width, size.height * ratio) / (zoom / 100);
  const height = width / ratio;
  const left = (size.width - width) * x / 100;
  const top = (size.height - height) * y / 100;

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !width || !height || saving) return;
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = {
      id: event.pointerId, clientX: event.clientX, clientY: event.clientY,
      left: x, top: y,
      travelX: rect.width * (size.width / width - 1),
      travelY: rect.height * (size.height / height - 1),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId || saving) return;
    if (start.travelX > 0.01) setX(clamp(start.left - (event.clientX - start.clientX) / start.travelX * 100));
    if (start.travelY > 0.01) setY(clamp(start.top - (event.clientY - start.clientY) / start.travelY * 100));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  async function apply() {
    if (!image.current || !width || !height || saving) return;
    setSaving(true);
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Seu navegador não conseguiu recortar a imagem.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image.current, left, top, width, height, 0, 0, canvas.width, canvas.height);
      await onApply(canvas.toDataURL("image/jpeg", 0.87));
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o recorte.");
    } finally { setSaving(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="studio-crop-dialog max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Recortar imagem</DialogTitle>
        <DialogDescription>Escolha o formato e mova a foto dentro da moldura. Só a área demarcada será salva.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-3 gap-2">
        {ratios.map(item => <Button key={item.id} type="button" size="sm" disabled={saving} variant={format === item.id ? "default" : "outline"} aria-pressed={format === item.id} onClick={() => { setFormat(item.id); setX(50); setY(50); }}>{item.label}</Button>)}
      </div>
      <div className="grid min-h-36 place-items-center rounded-app-xl bg-app-surface-muted p-3">
        {source && width > 0 && height > 0 ? (
          <div className="relative cursor-grab touch-none select-none overflow-hidden outline-2 outline-offset-2 outline-white focus-visible:ring-2 focus-visible:ring-app-ink active:cursor-grabbing"
            style={{ aspectRatio: ratio, width: "min(100%, " + Math.round(300 * ratio) + "px)" }}
            role="group" tabIndex={0} aria-label="Área de recorte. Arraste a foto ou use as setas do teclado."
            onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
            onKeyDown={event => {
              if (saving || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              const step = event.shiftKey ? 10 : 2;
              if (event.key === "ArrowLeft") setX(value => clamp(value + step));
              if (event.key === "ArrowRight") setX(value => clamp(value - step));
              if (event.key === "ArrowUp") setY(value => clamp(value + step));
              if (event.key === "ArrowDown") setY(value => clamp(value - step));
            }}>
            {/* A single image is rendered; the grid is a non-interactive overlay. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={source} alt="" draggable={false} className="pointer-events-none absolute block max-w-none select-none"
              style={{ width: size.width / width * 100 + "%", height: size.height / height * 100 + "%", left: -left / width * 100 + "%", top: -top / height * 100 + "%" }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 border border-white" style={{
              backgroundImage: "linear-gradient(to right, transparent calc(33.333% - .5px), var(--cp-crop-guide) 33.333%, transparent calc(33.333% + .5px), transparent calc(66.667% - .5px), var(--cp-crop-guide) 66.667%, transparent calc(66.667% + .5px)), linear-gradient(to bottom, transparent calc(33.333% - .5px), var(--cp-crop-guide) 33.333%, transparent calc(33.333% + .5px), transparent calc(66.667% - .5px), var(--cp-crop-guide) 66.667%, transparent calc(66.667% + .5px))",
            }} />
          </div>
        ) : <p className="text-sm text-app-ink-muted" role={failed ? "alert" : "status"}>{failed ? "Não foi possível abrir a imagem para recorte. Selecione uma foto da sua galeria." : "Preparando imagem…"}</p>}
      </div>
      <label className="grid gap-1 text-sm font-medium">Zoom · {zoom}%<ControlInput type="range" min={100} max={300} value={zoom} disabled={saving || !source} onChange={event => setZoom(Number(event.target.value))} /></label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="button" variant="outline" disabled={saving || !source} onClick={() => { setZoom(100); setX(50); setY(50); }}>Redefinir</Button>
        <Button type="button" disabled={!source || !width || saving} onClick={() => void apply()}>{saving ? "Salvando…" : "Aplicar recorte"}</Button>
      </div>
      <p className="text-xs text-app-ink-muted">A imagem fica neste navegador até a publicação.</p>
    </DialogContent>
  </Dialog>;
}
