"use client";
import { ControlButton } from "@/components/ui/controls";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Ellipsis, Pencil, RotateCcw, Sparkles, X } from "lucide-react";
import { InvitationView, type InvitationViewEvent } from "@/components/invitation-view";
import { BackLink } from "@/components/ui/back-link";
import { toast } from "sonner";

const actionClass = "grid size-12 shrink-0 place-items-center rounded-full border border-app-line bg-app-surface text-app-ink shadow-app-lg transition-colors hover:bg-app-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-ring";

export function OrganizerInvitationPreview({ event, archived = false }: { event: InvitationViewEvent; archived?: boolean }) {
  const [open, setOpen] = useState(false);
  const [openingRun, setOpeningRun] = useState(0);
  const [effectRun, setEffectRun] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const base = `/organizador/eventos/${encodeURIComponent(event._id)}`;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", dismiss); document.removeEventListener("pointerdown", outside); };
  }, [open]);

  function replayOpening() {
    setOpen(false);
    if (!event.invitationDesign || event.invitationDesign.opening === "none") {
      toast.info("Este convite não possui efeito de abertura.");
      return;
    }
    setEffectRun(0);
    setOpeningRun(value => value + 1);
    window.scrollTo({ top: 0, behavior: "instant" });
    trigger.current?.focus();
  }

  function testEffect() {
    setOpen(false);
    if (!event.invitationDesign || event.invitationDesign.effect === "none") {
      toast.info("Este convite não possui efeito de confirmação.");
      return;
    }
    setEffectRun(value => value + 1);
    trigger.current?.focus();
  }

  return <section data-organizer-invitation-preview className="min-w-0 w-full bg-app-canvas">
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-app-line bg-app-surface px-3 py-2 sm:px-6">
      <BackLink href={base}>Voltar ao evento</BackLink>
      <h1 className="font-heading text-sm font-semibold text-app-ink sm:text-base">Prévia do convite</h1>
    </header>
    <InvitationView key={openingRun} previewEvent={event} effectRun={effectRun} viewportPreview />
    <div aria-hidden="true" className="h-20" />
    <div ref={actions} className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(1rem+env(safe-area-inset-right))] z-[60] flex flex-col items-end gap-2 print:hidden">
      {open && <div id="preview-actions" role="group" aria-label="Ações da prévia" className="flex flex-col items-end gap-2">
        {!archived && <Link href={`${base}/editar`} className={actionClass} title="Editar convite" aria-label="Editar convite"><Pencil aria-hidden="true" className="size-5"/></Link>}
        <ControlButton type="button" className={actionClass} onClick={replayOpening} title="Testar abertura" aria-label="Testar abertura"><RotateCcw aria-hidden="true" className="size-5"/></ControlButton>
        <ControlButton type="button" className={actionClass} onClick={testEffect} title="Testar efeito de confirmação" aria-label="Testar efeito de confirmação"><Sparkles aria-hidden="true" className="size-5"/></ControlButton>
      </div>}
      <ControlButton ref={trigger} type="button" className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/25 transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-ring" aria-label={open ? "Fechar opções da prévia" : "Abrir opções da prévia"} aria-expanded={open} aria-controls={open ? "preview-actions" : undefined} title={open ? "Fechar opções" : "Opções da prévia"} onClick={() => setOpen(value => !value)}>
        {open ? <X aria-hidden="true" className="size-6"/> : <Ellipsis aria-hidden="true" className="size-6"/>}
      </ControlButton>
    </div>
  </section>;
}
