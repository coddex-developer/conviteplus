"use client";

import { useEffect, useState } from "react";
import { InvitationView, type InvitationViewEvent } from "@/components/invitation-view";

type PreviewState = { event: InvitationViewEvent; openingRun: number; effectRun: number };

export default function StudioPreviewPage() {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  useEffect(() => {
    if (window.parent === window) return;
    const receive = (message: MessageEvent) => {
      if (message.origin !== window.location.origin || message.source !== window.parent) return;
      if (message.data?.type !== "conviteplus:studio-preview:update") return;
      const payload = message.data.payload as PreviewState | undefined;
      if (!payload?.event || typeof payload.openingRun !== "number" || typeof payload.effectRun !== "number") return;
      setPreview(payload);
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: "conviteplus:studio-preview:ready" }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);
  if (!preview) return <p role="status" className="p-4 text-center text-sm">Aguardando a prévia do estúdio…</p>;
  return <InvitationView key={preview.openingRun} previewEvent={preview.event} effectRun={preview.effectRun} viewportPreview />;
}
