"use client";

import { useState } from "react";
import { Undo2, Redo2, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import styles from "./studio-draft-toolbar.module.css";

type Props = {
  editing: boolean; published: boolean; status: string; message: string; savedAt?: string | null;
  hasChanges: boolean; busy: boolean; localError: boolean; localCover: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onSave: () => Promise<void>; onRestore: () => Promise<void>;
  recoveryAvailable: boolean; onDownloadRecovery: () => void; needsReconnect: boolean;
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
  return <div className={styles.toolbar} data-studio-draft-toolbar>
    <div className="min-w-0 space-y-1">
      <p role="status" className="text-sm font-semibold">{state}</p>
      <p className="text-xs text-app-ink-muted">{props.published
        ? props.hasChanges ? "Há alterações que ainda não foram publicadas." : "O convite publicado permanece disponível."
        : "Publique quando terminar de revisar o convite."}</p>
      {props.localCover && <p className="text-xs text-app-ink-muted">A foto local fica neste aparelho até a publicação.</p>}
      {props.localError && <p role="alert" className="text-sm text-app-danger-ink">Não foi possível guardar uma cópia neste navegador.</p>}
      {props.message && <p role="alert" className="text-sm text-app-danger-ink">{props.message}</p>}
      {props.recoveryAvailable && <Button type="button" size="sm" variant="outline" onClick={props.onDownloadRecovery}>Baixar cópia anterior deste navegador</Button>}
      {props.needsReconnect && <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>Reconectar salvamento</Button>}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" type="button" disabled={props.busy || !props.canUndo} onClick={props.onUndo} aria-label="Desfazer alteração"><Undo2 />Desfazer</Button>
      <Button variant="outline" size="sm" type="button" disabled={props.busy || !props.canRedo} onClick={props.onRedo} aria-label="Refazer alteração"><Redo2 />Refazer</Button>
      {props.editing && <><Button variant="outline" size="sm" type="button" disabled={props.busy || props.status === "loading" || props.status === "conflict"} onClick={() => void props.onSave()}><Save />Salvar rascunho</Button>
        <Button variant="outline" size="sm" type="button" disabled={props.busy || props.status === "loading"} onClick={() => setConfirm(true)}><RotateCcw />{props.published ? "Restaurar publicação" : "Restaurar evento"}</Button></>}
    </div>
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
