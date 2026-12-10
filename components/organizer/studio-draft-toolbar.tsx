"use client";

import { useState, type ReactNode } from "react";
import { Undo2, Redo2, RotateCcw, Save, Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Props = {
  editing: boolean; published: boolean; status: string; message: string; savedAt?: string | null;
  hasChanges: boolean; busy: boolean; localError: boolean; localCover: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onSave: () => Promise<void>; onRestore: () => Promise<void>;
  recoveryAvailable: boolean; onDownloadRecovery: () => void; needsReconnect: boolean;
  viewControls?: ReactNode;
};
export function StudioDraftToolbar(props: Props) {
  const [confirm, setConfirm] = useState(false), [restoring, setRestoring] = useState(false), [error, setError] = useState("");
  const time = props.savedAt ? new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(props.savedAt)) : "";
  const state = props.status === "loading" ? "Carregando rascunho…" : props.status === "saving" ? "Salvando rascunho…"
    : props.status === "pending" ? "Alterações aguardando salvamento" : props.status === "conflict" ? "Rascunho alterado em outra sessão"
    : props.status === "error" ? "Salvamento precisa de atenção" : !props.editing ? `Rascunho neste navegador${time ? ` · ${time}` : ""}`
    : time ? `Rascunho salvo às ${time}` : "Rascunho pronto para editar";
  async function restore() {
    setRestoring(true); setError("");
    try { await props.onRestore(); setConfirm(false); } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível restaurar."); }
    finally { setRestoring(false); }
  }
  const hasWarning = props.localError || Boolean(props.message) || props.recoveryAvailable || props.needsReconnect || props.status === "conflict";
  const description = props.published
    ? props.hasChanges ? "Há alterações que ainda não foram publicadas." : "O convite publicado permanece disponível."
    : "Publique quando terminar de revisar o convite.";
  return <div className="relative mx-2 my-2 space-y-1 sm:mx-4" data-studio-draft-toolbar>
    <p role="status" className="sr-only">{state}. {description}</p>
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="flex items-center gap-1" role="group" aria-label="Histórico de alterações">
        <Button variant="outline" size="icon" className="size-11" type="button" disabled={props.busy || !props.canUndo} onClick={props.onUndo} aria-label="Desfazer alteração" title="Desfazer alteração"><Undo2 aria-hidden="true" /></Button>
        <Button variant="outline" size="icon" className="size-11" type="button" disabled={props.busy || !props.canRedo} onClick={props.onRedo} aria-label="Refazer alteração" title="Refazer alteração"><Redo2 aria-hidden="true" /></Button>
        {props.editing && <details className="relative">
          <summary aria-label="Opções do rascunho" title="Opções do rascunho" className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full border border-app-line-strong bg-app-surface text-app-ink focus-visible:outline-2 focus-visible:outline-app-brand [&::-webkit-details-marker]:hidden"><Ellipsis className="size-5" aria-hidden="true" /></summary>
          <div className="absolute left-0 top-full z-30 mt-2 grid w-56 gap-2 rounded-xl border border-app-line bg-app-surface p-3 shadow-lg">
            <p className="text-xs font-semibold">{state}</p>
            <p className="text-xs text-app-ink-muted">{description}</p>
            {props.localCover && <p className="text-xs text-app-ink-muted">A foto local fica neste aparelho até a publicação.</p>}
            <Button variant="outline" size="sm" className="min-h-11" type="button" disabled={props.busy || props.status === "loading" || props.status === "conflict"} onClick={() => void props.onSave()}><Save />Salvar rascunho</Button>
            <Button variant="outline" size="sm" className="min-h-11" type="button" disabled={props.busy || props.status === "loading"} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); setConfirm(true); }}><RotateCcw />{props.published ? "Restaurar publicação" : "Restaurar evento"}</Button>
          </div>
        </details>}
      </div>
      {props.viewControls}
    </div>
    {hasWarning && <div className="space-y-1 rounded-lg border border-app-line bg-app-surface px-3 py-2">
      {props.status === "conflict" && <p role="alert" className="text-xs font-semibold text-app-danger-ink">{state}</p>}
      {props.localError && <p role="alert" className="text-xs text-app-danger-ink">Não foi possível guardar uma cópia neste navegador.</p>}
      {props.message && <p role="alert" className="text-xs text-app-danger-ink">{props.message}</p>}
      {props.recoveryAvailable && <Button type="button" size="sm" variant="outline" onClick={props.onDownloadRecovery}>Baixar cópia anterior deste navegador</Button>}
      {props.needsReconnect && <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>Reconectar salvamento</Button>}
    </div>}
    {!props.editing && props.localCover && <p className="text-xs text-app-ink-muted">A foto local fica neste aparelho até a publicação.</p>}
    <Dialog open={confirm} onOpenChange={open => { if (!restoring) setConfirm(open); }}>
      <DialogContent><DialogHeader><DialogTitle>Descartar alterações do rascunho?</DialogTitle>
        <DialogDescription>O editor voltará ao conteúdo atual do evento. As alterações deste rascunho serão descartadas. As respostas e a lista de presentes do evento serão preservadas.</DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={restoring} onClick={() => setConfirm(false)}>Continuar editando</Button>
          <Button type="button" disabled={restoring} onClick={() => void restore()}>{restoring ? "Restaurando…" : "Descartar e restaurar"}</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
