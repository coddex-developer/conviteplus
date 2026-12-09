"use client";
import { ControlButton, ControlSelect } from "@/components/ui/controls";
import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff } from "lucide-react";
import { isTicketTokenFormat } from "@/lib/ticketing/token-format";
import { createScanLatch } from "@/lib/ticketing/gate-client";
import { createTicketQrDecoder } from "./ticket-qr-decoder";

export default function TicketScanner({ onScan, paused = false, continuous = false }: { onScan: (token: string) => void | Promise<void>; paused?: boolean; continuous?: boolean }) {
  const callback = useRef(onScan), pausedRef = useRef(paused);
  useEffect(() => { callback.current = onScan; }, [onScan]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), generation = useRef(0), timer = useRef<number | undefined>(undefined);
  const decoder = useRef<ReturnType<typeof createTicketQrDecoder> | null>(null);
  const [active, setActive] = useState(false), [starting, setStarting] = useState(false), [message, setMessage] = useState("");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]), [camera, setCamera] = useState("");
  const [torchAvailable, setTorchAvailable] = useState(false), [torch, setTorch] = useState(false), [torchBusy, setTorchBusy] = useState(false);

  function stop() {
    generation.current++; if (timer.current !== undefined) window.clearTimeout(timer.current);
    decoder.current?.close(); decoder.current = null;
    stream.current?.getTracks().forEach(track => track.stop()); stream.current = null;
    if (video.current) video.current.srcObject = null;
    setActive(false); setStarting(false); setTorch(false); setTorchAvailable(false);
  }
  useEffect(() => {
    const release = () => {
      generation.current++; if (timer.current !== undefined) window.clearTimeout(timer.current);
      decoder.current?.close(); decoder.current = null;
      stream.current?.getTracks().forEach(track => track.stop()); stream.current = null;
    };
    const visibility = () => { if (document.hidden) { release(); setActive(false); setStarting(false); setTorch(false); } };
    document.addEventListener("visibilitychange", visibility); window.addEventListener("pagehide", release);
    return () => { document.removeEventListener("visibilitychange", visibility); window.removeEventListener("pagehide", release); release(); };
  }, []);

  async function start(deviceId = camera) {
    stop(); setStarting(true); setMessage("");
    const current = generation.current, latch = createScanLatch();
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof Worker === "undefined") throw new Error("Câmera indisponível neste navegador. Use o código manual.");
      const media = await navigator.mediaDevices.getUserMedia({ video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } }), width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (current !== generation.current || !video.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      const track = media.getVideoTracks()[0];
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (current !== generation.current) return;
      setCameras(devices.filter(device => device.kind === "videoinput"));
      setCamera(track.getSettings().deviceId ?? deviceId);
      setTorchAvailable(Boolean((track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean })?.torch));
      const reader = createTicketQrDecoder(); decoder.current = reader;
      const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Leitura indisponível. Use o código manual.");
      video.current.srcObject = media; setActive(true); setStarting(false); await video.current.play();
      setMessage("Aponte para o QR Code atual, aberto na carteira do titular.");
      async function tick() {
        const currentVideo = video.current;
        if (current !== generation.current || !currentVideo || !context) return;
        try {
          if (!pausedRef.current && currentVideo.readyState >= 2 && currentVideo.videoWidth > 0 && currentVideo.videoHeight > 0) {
            const scale = Math.min(1, 960 / Math.max(currentVideo.videoWidth, currentVideo.videoHeight));
            canvas.width = Math.max(1, Math.round(currentVideo.videoWidth * scale)); canvas.height = Math.max(1, Math.round(currentVideo.videoHeight * scale));
            context.drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
            const decoded = await reader.read(context.getImageData(0, 0, canvas.width, canvas.height));
            if (current !== generation.current) return;
            const token = decoded && isTicketTokenFormat(decoded) ? decoded : null;
            if (token && latch.accept(token)) {
              if (!continuous) { stop(); await callback.current(token); setMessage("Código reconhecido. Aguarde a confirmação online da entrada."); return; }
              setMessage("Conferindo ingresso…"); await callback.current(token);
              if (current !== generation.current) return;
              setMessage("Afaste o ingresso lido antes de apresentar o próximo.");
            } else if (!token) { latch.accept(null); if (decoded) setMessage("Este código não é um ingresso ConvitePlus. Use o QR atual da carteira."); }
          }
        } catch {
          if (current === generation.current) { stop(); setMessage("A leitura foi interrompida. Reabra a câmera ou use o código manual."); }
          return;
        }
        if (current === generation.current) timer.current = window.setTimeout(() => void tick(), 250);
      }
      void tick();
    } catch (error) {
      if (current === generation.current) {
        stop();
        setMessage(error instanceof Error && error.name === "NotAllowedError" ? "A câmera não foi autorizada. Libere a permissão do navegador ou use o código manual." : "Não foi possível abrir essa câmera. Escolha outra ou use o código manual.");
      }
    }
  }

  async function toggleTorch() {
    const track = stream.current?.getVideoTracks()[0]; if (!track || !torchAvailable || torchBusy) return;
    setTorchBusy(true);
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet & { torch: boolean }] }); setTorch(!torch); }
    catch { setMessage("A lanterna não está disponível nesta câmera."); setTorchAvailable(false); }
    finally { setTorchBusy(false); }
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <ControlButton type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-app-line px-4 text-sm font-semibold" onClick={() => active || starting ? stop() : void start()}><Camera aria-hidden="true" className="size-4" />{active ? "Fechar câmera" : starting ? "Cancelar abertura" : "Abrir câmera"}</ControlButton>
      {active && torchAvailable && <ControlButton type="button" aria-pressed={torch} disabled={torchBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-app-line px-3 text-sm font-semibold" onClick={() => void toggleTorch()}>{torch ? <FlashlightOff aria-hidden="true" className="size-4" /> : <Flashlight aria-hidden="true" className="size-4" />}{torch ? "Apagar lanterna" : "Acender lanterna"}</ControlButton>}
    </div>
    {cameras.length > 1 && <label className="block space-y-1.5 text-sm font-medium"><span>Câmera</span><ControlSelect value={camera} disabled={starting} onChange={event => { const selected = event.target.value; setCamera(selected); if (active) void start(selected); }} className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3">{cameras.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Câmera ${index + 1}`}</option>)}</ControlSelect></label>}
    <video ref={video} aria-hidden="true" muted playsInline className={active ? "aspect-video w-full rounded-xl bg-app-surface-muted object-cover" : "hidden"} />
    <p role="status" className="text-sm leading-6 text-app-ink-muted">{paused && active ? "Leitura pausada enquanto o resultado é conferido." : message}</p>
  </div>;
}
