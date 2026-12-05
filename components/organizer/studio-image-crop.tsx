"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";

const ratios = [
  { id: "vertical", label: "Vertical", ratio: 3 / 4 },
  { id: "horizontal", label: "Horizontal", ratio: 16 / 9 },
  { id: "square", label: "Quadrado", ratio: 1 },
] as const;

export function StudioImageCrop({ file, onClose, onApply }: {
  file: File;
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
  const image = useRef<HTMLImageElement | null>(null);
  const ratio = ratios.find(item => item.id === format)!.ratio;
  useEffect(() => {
    const url = URL.createObjectURL(file);
    let active = true;
    const picture = new window.Image();
    picture.onload = () => {
      if (!active) return;
      if (!picture.naturalWidth || !picture.naturalHeight) return;
      image.current = picture;
      const aspect = picture.naturalWidth / picture.naturalHeight;
      setFormat(aspect > 1.08 ? "horizontal" : aspect < 0.92 ? "vertical" : "square");
      setSource(url);
      setSize({ width: picture.naturalWidth, height: picture.naturalHeight });
    };
    picture.onerror = () => { if (active) toast.error("Não foi possível abrir essa imagem. Escolha JPG, PNG ou WebP."); };
    picture.src = url;
    return () => { active = false; image.current = null; URL.revokeObjectURL(url); };
  }, [file]);

  const width = Math.min(size.width, size.height * ratio) / (zoom / 100);
  const height = width / ratio;
  const left = (size.width - width) * x / 100;
  const top = (size.height - height) * y / 100;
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
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Recortar imagem</DialogTitle>
        <DialogDescription>Escolha o formato e ajuste a parte da foto que deseja usar.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-3 gap-2">
        {ratios.map(item => <Button key={item.id} type="button" size="sm" variant={format === item.id ? "default" : "outline"} aria-pressed={format === item.id} onClick={() => setFormat(item.id)}>{item.label}</Button>)}
      </div>
      <div className="grid min-h-36 place-items-center rounded-app-xl bg-app-surface-muted p-3">
        {source && width > 0 ? <div role="img" aria-label="Prévia do recorte" className="rounded-lg border border-app-line bg-no-repeat shadow-sm"
          style={{ aspectRatio: ratio, width: "min(100%, " + Math.round(240 * ratio) + "px)", backgroundImage: "url(" + JSON.stringify(source) + ")", backgroundSize: (size.width / width * 100) + "% " + (size.height / height * 100) + "%", backgroundPosition: x + "% " + y + "%" }} /> : <p className="text-sm text-app-ink-muted">Preparando imagem…</p>}
      </div>
      <label className="grid gap-1 text-sm font-medium">Zoom · {zoom}%<input type="range" min={100} max={300} value={zoom} onChange={event => setZoom(Number(event.target.value))} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-1 text-xs font-medium">Posição horizontal<input className="min-w-0 w-full" type="range" min={0} max={100} value={x} onChange={event => setX(Number(event.target.value))} /></label>
        <label className="grid min-w-0 gap-1 text-xs font-medium">Posição vertical<input className="min-w-0 w-full" type="range" min={0} max={100} value={y} onChange={event => setY(Number(event.target.value))} /></label>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={saving} onClick={() => { setZoom(100); setX(50); setY(50); }}>Redefinir</Button>
        <Button type="button" disabled={!source || saving} onClick={() => void apply()}>{saving ? "Salvando…" : "Aplicar recorte"}</Button>
      </div>
      <p className="text-xs text-app-ink-muted">A imagem fica neste navegador até a publicação.</p>
    </DialogContent>
  </Dialog>;
}
