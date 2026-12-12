"use client";

import "@/components/ui/fixed-surfaces.css";
import { ControlInput } from "@/components/ui/controls";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import { prepareStudioCropSource } from "./studio-crop-source";

const ratios = [
  { id: "vertical", label: "Vertical", ratio: 3 / 4 },
  { id: "horizontal", label: "Horizontal", ratio: 16 / 9 },
  { id: "square", label: "Quadrado", ratio: 1 },
] as const;

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function StudioImageCrop({ file, onClose, onApply, squareOnly = false }: {
  squareOnly?: boolean;
  file: File | string;
  onClose: () => void;
  onApply: (dataUrl: string) => Promise<void>;
}) {
  const [loadedFile, setLoadedFile] = useState<File | string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [format, setFormat] = useState<(typeof ratios)[number]["id"]>(squareOnly ? "square" : "vertical");
  const [zoom, setZoom] = useState(100);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [saving, setSaving] = useState(false);
  const [failedFile, setFailedFile] = useState<File | string | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const preview = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ id: number; clientX: number; clientY: number; left: number; top: number; travelX: number; travelY: number } | null>(null);
  const ratio = ratios.find(item => item.id === format)!.ratio;
  const ready = loadedFile === file;
  const failed = failedFile === file;

  useEffect(() => {
    let active = true;
    let release = () => {};
    const picture = new window.Image();
    picture.onload = () => {
      if (!active) return;
      if (!picture.naturalWidth || !picture.naturalHeight) { setFailedFile(file); return; }
      image.current = picture;
      const aspect = picture.naturalWidth / picture.naturalHeight;
      setFormat(squareOnly ? "square" : aspect > 1.08 ? "horizontal" : aspect < 0.92 ? "vertical" : "square");
      setLoadedFile(file);
      setFailedFile(null);
      setSize({ width: picture.naturalWidth, height: picture.naturalHeight });
    };
    picture.onerror = () => { if (active) setFailedFile(file); };
    void prepareStudioCropSource(file).then(source => {
      if (!active) { source.release(); return; }
      release = source.release;
      if (/^https?:\/\//i.test(source.url)) picture.crossOrigin = "anonymous";
      picture.src = source.url;
    }).catch(() => { if (active) setFailedFile(file); });
    return () => { active = false; picture.onload = null; picture.onerror = null; image.current = null; release(); };
  }, [file, squareOnly]);

  const width = Math.min(size.width, size.height * ratio) / (zoom / 100);
  const height = width / ratio;
  const left = (size.width - width) * x / 100;
  const top = (size.height - height) * y / 100;

  useEffect(() => {
    const canvas = preview.current, picture = image.current;
    if (!ready || !canvas || !picture || !width || !height) return;
    // Raster pixels only: the same decoded image and source rectangle used by the final crop.
    canvas.width = Math.max(1, Math.round(600 * ratio));
    canvas.height = 600;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, left, top, width, height, 0, 0, canvas.width, canvas.height);
  }, [ready, ratio, left, top, width, height]);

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
        <DialogDescription>{squareOnly ? "Ajuste o retrato dentro da moldura. A arte temática não será alterada." : "Escolha o formato e mova a foto dentro da moldura. Só a área demarcada será salva."}</DialogDescription>
      </DialogHeader>
      {!squareOnly && <div className="grid grid-cols-3 gap-2">
        {ratios.map(item => <Button key={item.id} type="button" size="sm" disabled={saving} variant={format === item.id ? "default" : "outline"} aria-pressed={format === item.id} onClick={() => { setFormat(item.id); setX(50); setY(50); }}>{item.label}</Button>)}
      </div>}
      <div className="grid min-h-36 place-items-center rounded-app-xl bg-app-surface-muted p-3">
        {ready && width > 0 && height > 0 ? (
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
            <canvas ref={preview} aria-hidden="true" className="pointer-events-none absolute inset-0 block h-full w-full select-none" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 border border-white" style={{
              backgroundImage: "linear-gradient(to right, transparent calc(33.333% - .5px), var(--cp-crop-guide) 33.333%, transparent calc(33.333% + .5px), transparent calc(66.667% - .5px), var(--cp-crop-guide) 66.667%, transparent calc(66.667% + .5px)), linear-gradient(to bottom, transparent calc(33.333% - .5px), var(--cp-crop-guide) 33.333%, transparent calc(33.333% + .5px), transparent calc(66.667% - .5px), var(--cp-crop-guide) 66.667%, transparent calc(66.667% + .5px))",
            }} />
          </div>
        ) : <p className="text-sm text-app-ink-muted" role={failed ? "alert" : "status"}>{failed ? "Não foi possível abrir a imagem para recorte. Selecione uma foto JPG, PNG ou WebP da sua galeria." : "Preparando imagem…"}</p>}
      </div>
      <label className="grid gap-1 text-sm font-medium">Zoom · {zoom}%<ControlInput type="range" min={100} max={300} value={zoom} disabled={saving || !ready} onChange={event => setZoom(Number(event.target.value))} /></label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Cancelar</Button>
        <Button type="button" variant="outline" disabled={saving || !ready} onClick={() => { setZoom(100); setX(50); setY(50); }}>Redefinir</Button>
        <Button type="button" disabled={!ready || !width || saving} onClick={() => void apply()}>{saving ? "Salvando…" : "Aplicar recorte"}</Button>
      </div>
      <p className="text-xs text-app-ink-muted">A imagem fica neste navegador até a publicação.</p>
    </DialogContent>
  </Dialog>;
}
