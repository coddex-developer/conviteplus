"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Props = {
  editing: boolean; status: string; message: string; savedAt?: string | null;
  busy: boolean; localError: boolean; needsReconnect: boolean;
  onRestart: () => Promise<void>;
};

export function StudioDraftToolbar(props: Props) {
  const [confirm, setConfirm] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState("");
  const time = props.savedAt ? new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(props.savedAt)) : "";
  const state = props.status === "loading" ? "Carregando rascunho…" : props.status === "saving" ? "Salvando rascunho…"
    : props.status === "pending" ? "Alterações aguardando salvamento" : props.status === "conflict" ? "Rascunho alterado em outra sessão"
    : props.status === "error" ? "Salvamento precisa de atenção" : !props.editing ? "Rascunho neste navegador"
    : time ? `Rascunho salvo às ${time}` : "Rascunho pronto para editar";
  async function restart() {
    if (restarting) return;
    setRestarting(true); setError("");
    try { await props.onRestart(); setConfirm(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível recomeçar."); }
    finally { setRestarting(false); }
  }
  return <div className="studio-compact-toolbar" data-studio-draft-toolbar>
    <div className="flex min-w-0 items-center justify-between gap-2">
      <p role="status" className="truncate text-xs text-app-ink-muted">{state}</p>
      <Button variant="ghost" size="sm" className="min-h-11 shrink-0 gap-1.5 px-2" type="button" disabled={props.busy || restarting} onClick={() => { setError(""); setConfirm(true); }}>
        <RotateCcw aria-hidden="true" className="size-4"/>Começar do zero
      </Button>
    </div>
    {(props.localError || props.message || props.needsReconnect) && <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
      {props.localError && <p role="alert" className="text-app-danger-ink">Não foi possível salvar neste navegador.</p>}
      {props.message && <p role="alert" className="text-app-danger-ink">{props.message}</p>}
      {props.needsReconnect && <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>Reconectar salvamento</Button>}
    </div>}
    <Dialog open={confirm} onOpenChange={open => { if (!restarting) setConfirm(open); }}>
      <DialogContent showCloseButton={!restarting}>
        <DialogHeader><DialogTitle>Começar do zero?</DialogTitle>
          <DialogDescription>Os dados e as escolhas deste rascunho serão limpos e você voltará à primeira etapa.{props.editing ? " O evento publicado, respostas e presentes já reservados ou recebidos serão preservados." : ""}</DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={restarting} onClick={() => setConfirm(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" disabled={restarting} onClick={() => void restart()}>{restarting ? "Reiniciando…" : "Limpar e recomeçar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
