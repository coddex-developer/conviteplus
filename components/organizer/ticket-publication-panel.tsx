"use client";

import { useRef, useState } from "react";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { AppSurface } from "@/components/ui/app-surfaces";
import { useRouter } from "next/navigation";
import { Copy, Power, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2.5 text-xs font-semibold disabled:opacity-50 sm:px-4 sm:text-sm";
const neutral = "border border-app-line bg-app-surface-muted text-app-ink";

export default function TicketPublicationPanel({ eventId, eventName, href, paused, cancelled }: {
  eventId: string; eventName: string; href: string; paused: boolean; cancelled: boolean;
}) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [shareDialog, setShareDialog] = useState(false);
  const [manualUrl, setManualUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function fullUrl() { return new URL(href, window.location.origin).href; }

  async function copy(insideDialog = false) {
    setMessage("");
    const url = fullUrl();
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copiado.");
    } catch {
      if (insideDialog) {
        field.current?.focus();
        field.current?.select();
      } else {
        setManualUrl(url);
        setShareDialog(true);
      }
      setMessage("Selecione o endereço para copiar.");
    }
  }

  async function share() {
    setMessage("");
    const url = fullUrl();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: eventName, url });
        return;
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
      }
    }
    setManualUrl(url);
    setShareDialog(true);
  }

  async function changePublication() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/organizador/eventos/${encodeURIComponent(eventId)}/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: paused ? "republish" : "unpublish" }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.paused !== !paused) {
        setError(response.status === 409 ? "O estado do evento mudou. Atualize a página e confira a publicação." : "Não foi possível atualizar a publicação. Confira o estado antes de tentar de novo.");
        router.refresh();
        return;
      }
      setMessage(paused ? "Página publicada novamente." : "Página retirada do ar.");
      setDialog(false);
      router.refresh();
    } catch {
      setError("Não foi possível confirmar a alteração. Confira o estado antes de tentar de novo.");
      router.refresh();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const canShare = !paused && !cancelled;
  return <AppSurface aria-labelledby="event-publication" className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-4 shadow-app-xs sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="event-publication" className="font-heading text-lg font-bold">Publicação e link</h2>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${canShare ? "bg-app-success-soft text-app-success-ink" : "bg-app-surface-muted text-app-ink-muted"}`}>{cancelled ? "Evento cancelado" : paused ? "Fora do ar" : "Visível ao público"}</span>
    </div>
    {canShare ? <a className="block truncate rounded-lg bg-app-surface-muted px-3 py-2 text-sm text-app-ink-muted underline decoration-app-line underline-offset-4" href={href} target="_blank" rel="noopener noreferrer">{href.replace(/^https?:\/\//, "")}</a> : <p className="text-sm text-app-ink-muted">{cancelled ? "A página pública informa o cancelamento." : "A página está oculta. Novas compras e inscrições estão indisponíveis."}</p>}
    <div className="flex flex-wrap gap-2">
      {canShare && <>
        <ControlButton type="button" className={`${button} ${neutral}`} onClick={() => void copy()}><Copy aria-hidden="true" size={16} />Copiar link</ControlButton>
        <ControlButton type="button" className={`${button} bg-app-brand text-app-brand-fg`} onClick={() => void share()}><Share2 aria-hidden="true" size={16} />Compartilhar</ControlButton>
      </>}
      {!cancelled && <ControlButton type="button" className={`${button} ${paused ? "bg-app-brand text-app-brand-fg" : "bg-app-danger-soft text-app-danger-ink"}`} onClick={() => { setError(""); setDialog(true); }}><Power aria-hidden="true" size={16} />{paused ? "Publicar novamente" : "Tirar do ar"}</ControlButton>}
    </div>
    {message && !shareDialog && <p role="status" className="text-sm text-app-ink-muted">{message}</p>}
    <Dialog open={shareDialog} onOpenChange={setShareDialog}>
      {shareDialog && <DialogContent showCloseButton={false}>
        <DialogTitle>Compartilhar evento</DialogTitle>
        <DialogDescription>Copie o endereço para enviar por onde preferir.</DialogDescription>
        <ControlInput ref={field} readOnly value={manualUrl} aria-label="Endereço público do evento" onFocus={event => event.currentTarget.select()} className="min-w-0 rounded-lg border border-app-line p-3 text-app-ink" />
        {message && <p role="status">{message}</p>}
        <div className="flex flex-wrap gap-2">
          <ControlButton type="button" onClick={() => void copy(true)} className={`${button} bg-app-brand text-app-brand-fg`}>Copiar endereço</ControlButton>
          <a href={`https://wa.me/?text=${encodeURIComponent(eventName + "\n" + manualUrl)}`} target="_blank" rel="noopener noreferrer" className={`${button} ${neutral}`}>WhatsApp</a>
          <ControlButton type="button" onClick={() => setShareDialog(false)} className={`${button} ${neutral}`}>Fechar</ControlButton>
        </div>
      </DialogContent>}
    </Dialog>
    <Dialog open={dialog} onOpenChange={open => { if (!busy.current) setDialog(open); }}>
      {dialog && <DialogContent showCloseButton={false}>
        <DialogTitle>{paused ? "Publicar novamente?" : "Tirar a página do ar?"}</DialogTitle>
        <DialogDescription>{paused ? "A página voltará ao mesmo endereço. Os prazos, lotes e limites atuais não mudam. Vendas já encerradas não serão reabertas." : "A página pública ficará indisponível para novas compras e inscrições. Pedidos existentes, ingressos já emitidos e a portaria não serão cancelados."}</DialogDescription>
        {error && <p role="alert" className="text-app-danger-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <ControlButton type="button" disabled={pending} onClick={() => setDialog(false)} className={`${button} ${neutral}`}>Voltar</ControlButton>
          <ControlButton type="button" disabled={pending} onClick={() => void changePublication()} className={`${button} ${paused ? "bg-app-brand text-app-brand-fg" : "bg-app-danger-soft text-app-danger-ink"}`}>{pending ? "Salvando…" : paused ? "Publicar novamente" : "Tirar do ar"}</ControlButton>
        </div>
      </DialogContent>}
    </Dialog>
  </AppSurface>;
}
