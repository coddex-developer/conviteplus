"use client";
import { useEffect, useRef, useState } from "react";
type Detector = { detect(source: HTMLVideoElement | ImageBitmap): Promise<{ rawValue: string }[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;
import { isTicketTokenFormat } from "@/lib/ticketing/token-format";
export default function TicketScanner({ onScan }: { onScan: (token: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  function stop() {
    generation.current++;
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setActive(false);
  }
  useEffect(() => () => { generation.current++; if (timer.current !== undefined) window.clearTimeout(timer.current); stream.current?.getTracks().forEach(track => track.stop()); }, []);
  function detector() { const C = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector; return C ? new C({ formats: ["qr_code"] }) : null; }
  async function start() {
    stop(); setMessage("");
    const current = generation.current;
    try {
      const d = detector();
      if (!d || !navigator.mediaDevices?.getUserMedia) throw new Error("Leitura por câmera indisponível neste navegador. Digite o código manualmente.");
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (current !== generation.current || !video.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media; video.current.srcObject = media; setActive(true); await video.current.play();
      async function tick() {
        if (current !== generation.current || !video.current || !d) return;
        try {
          const rows = await d.detect(video.current);
          if (current !== generation.current) return;
          const hit = rows.find(row => isTicketTokenFormat(row.rawValue));
          if (hit) { stop(); onScan(hit.rawValue); setMessage("Código reconhecido. A entrada depende da validação online."); return; }
          if (rows.length) setMessage("QR Code externo ou inválido. Nenhum acesso autorizado.");
        } catch { /* camera may still be warming up */ }
        if (current === generation.current) timer.current = window.setTimeout(tick, 250);
      }
      void tick();
    } catch (error) { if (current === generation.current) { stop(); setMessage(error instanceof Error ? error.message : "Câmera indisponível."); } }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-xl border px-3" onClick={() => active ? stop() : void start()}>{active ? "Fechar câmera" : "Ler QR pela câmera"}</button>
    </div>
    <video ref={video} muted playsInline className={active ? "w-full max-w-sm rounded-xl" : "hidden"} />
    <p role="status" className="text-sm">{message}</p>
  </div>;
}
