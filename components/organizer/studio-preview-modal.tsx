"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, Smartphone, Tablet, Sparkles, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { InvitationViewEvent } from "@/components/invitation-view";

const devices = {
  mobile: { label: "Celular", width: 390, height: 844, Icon: Smartphone },
  tablet: { label: "Tablet", width: 768, height: 1024, Icon: Tablet },
  desktop: { label: "Desktop", width: 1440, height: 900, Icon: Monitor },
} as const;

type Device = keyof typeof devices;
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: InvitationViewEvent;
  openingRun: number;
  effectRun: number;
  canTestEffect: boolean;
  canReplay: boolean;
  onTestEffect: () => void;
  onReplay: () => void;
};

function PreviewViewport({ event, openingRun, effectRun, device }: Pick<Props, "event" | "openingRun" | "effectRun"> & { device: Device }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState({ width: 0, height: 0 });
  const { width, height, label } = devices[device];
  const scale = Math.min(1, available.width / width, available.height / height);

  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({
      type: "conviteplus:studio-preview:update",
      payload: { event, openingRun, effectRun },
    }, window.location.origin);
  }, [event, openingRun, effectRun]);

  useEffect(() => {
    const receive = (message: MessageEvent) => {
      if (message.origin === window.location.origin && message.source === frame.current?.contentWindow &&
          message.data?.type === "conviteplus:studio-preview:ready") send();
    };
    window.addEventListener("message", receive);
    send();
    return () => window.removeEventListener("message", receive);
  }, [send]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setAvailable({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div ref={stage} className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-app-surface-muted">
    <div className="relative shrink-0 overflow-hidden rounded-lg shadow-sm" style={{ width: width * scale, height: height * scale }}>
      <iframe ref={frame} src="/studio-preview" title={`Convite em ${label}`} onLoad={send}
        className="absolute left-0 top-0 block max-w-none border-0 bg-white"
        style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }} />
    </div>
  </div>;
}

export function StudioPreviewModal(props: Props) {
  const [device, setDevice] = useState<Device>("mobile");
  const selected = devices[device];
  return <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent viewportClassName="fixed inset-0 z-[51] grid min-h-0 place-items-center p-2 sm:p-4"
      className="!flex h-full max-h-[96dvh] max-w-[96rem] min-w-0 flex-col gap-2 !overflow-hidden p-3 sm:gap-3 sm:p-4">
      <DialogHeader className="shrink-0 pr-10">
        <DialogTitle>Prévia do convidado</DialogTitle>
        <DialogDescription>Teste o convite em diferentes telas, sem enviar respostas reais.</DialogDescription>
      </DialogHeader>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Tamanho de tela" className="flex flex-wrap gap-1">
          {(Object.keys(devices) as Device[]).map(key => {
            const { Icon, label } = devices[key];
            return <Button key={key} type="button" size="sm" className="min-h-10 px-2 sm:px-3"
              variant={device === key ? "default" : "outline"} aria-pressed={device === key} onClick={() => setDevice(key)}>
              <Icon aria-hidden="true" />{label}
            </Button>;
          })}
        </div>
        <span className="text-xs tabular-nums text-app-ink-muted">{selected.width} × {selected.height} px</span>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1">
        <Button type="button" size="sm" variant="outline" disabled={!props.canTestEffect} onClick={props.onTestEffect}>
          <Sparkles aria-hidden="true" />Experimentar efeito
        </Button>
        {props.canReplay && <Button type="button" size="sm" variant="outline" onClick={props.onReplay}>
          <RotateCcw aria-hidden="true" />Repetir abertura
        </Button>}
      </div>
      {props.open && <PreviewViewport event={props.event} openingRun={props.openingRun} effectRun={props.effectRun} device={device} />}
      <Button type="button" variant="outline" className="shrink-0 self-end" onClick={() => props.onOpenChange(false)}>Voltar à edição</Button>
    </DialogContent>
  </Dialog>;
}
