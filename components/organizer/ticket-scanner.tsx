"use client";
import { ControlButton } from "@/components/ui/controls";
import { useEffect, useRef, useState } from "react";
import { isTicketTokenFormat } from "@/lib/ticketing/token-format";
import { createScanLatch } from "@/lib/ticketing/gate-client";

export default function TicketScanner({ onScan, paused=false, continuous=false }: { onScan: (token: string) => void|Promise<void>; paused?:boolean; continuous?:boolean }) {
  const callback=useRef(onScan),pausedRef=useRef(paused);
  useEffect(()=>{callback.current=onScan;},[onScan]);
  useEffect(()=>{pausedRef.current=paused;},[paused]);
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),generation=useRef(0),timer=useRef<number|undefined>(undefined);
  const [active,setActive]=useState(false),[starting,setStarting]=useState(false),[message,setMessage]=useState("");
  function stop(){
    generation.current++; if(timer.current!==undefined)window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;
    if(video.current)video.current.srcObject=null;
    setActive(false);setStarting(false);
  }
  useEffect(()=>{
    const release=()=>{generation.current++;if(timer.current!==undefined)window.clearTimeout(timer.current);stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;};
    const visibility=()=>{if(document.hidden){release();setActive(false);setStarting(false);}};
    document.addEventListener("visibilitychange",visibility);window.addEventListener("pagehide",release);
    return()=>{document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",release);release();};
  },[]);
  async function start(){
    stop();setStarting(true);setMessage("");
    const current=generation.current,latch=createScanLatch();
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error("Câmera indisponível neste navegador. Use o código manual.");
      // Bundle locally; no CDN, no image upload, no reliance on BarcodeDetector (unavailable on many iPhones).
      const {default:decode}=await import("jsqr");
      if(current!==generation.current)return;
      const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
      if(!ctx)throw new Error("Leitura indisponível. Use o código manual.");
      const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
      if(current!==generation.current||!video.current){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;video.current.srcObject=media;setActive(true);setStarting(false);await video.current.play();
      async function tick(){
        const v=video.current;
        if(current!==generation.current||!v||!ctx)return;
        try{
          if(!pausedRef.current&&v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0){
            const scale=Math.min(1,960/Math.max(v.videoWidth,v.videoHeight));
            canvas.width=Math.max(1,Math.round(v.videoWidth*scale));canvas.height=Math.max(1,Math.round(v.videoHeight*scale));
            ctx.drawImage(v,0,0,canvas.width,canvas.height);
            const image=ctx.getImageData(0,0,canvas.width,canvas.height);
            const hit=decode(image.data,image.width,image.height,{inversionAttempts:"attemptBoth"});
            const token=hit&&isTicketTokenFormat(hit.data)?hit.data:null;
            if(token&&latch.accept(token)){if(!continuous){stop();await callback.current(token);setMessage("Código reconhecido. A entrada depende da validação online.");return;}setMessage("Consultando servidor…");await callback.current(token);if(current!==generation.current)return;setMessage("Aponte a câmera para o próximo ingresso.");}
            else if(!token){latch.accept(null);if(hit)setMessage("QR Code externo ou inválido. Nenhum acesso autorizado.");}
          }
        }catch{/* a camera frame can fail during startup */}
        if(current===generation.current)timer.current=window.setTimeout(()=>void tick(),250);
      }
      void tick();
    }catch(error){if(current===generation.current){stop();setMessage(error instanceof Error?error.message:"Câmera indisponível.");}}
  }
  return <div className="space-y-2"><ControlButton type="button" className="min-h-11 rounded-xl border px-3" onClick={()=>active||starting?stop():void start()}>{active?"Fechar câmera":starting?"Cancelar abertura":"Ler QR pela câmera"}</ControlButton><video ref={video} muted playsInline className={active?"w-full max-w-sm rounded-xl":"hidden"}/><p role="status" className="text-sm">{message}</p></div>;
}
