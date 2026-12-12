"use client";

import { useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Props = {
  editing: boolean; status: string; message: string; savedAt?: string | null;
  busy: boolean; localError: boolean; needsReconnect: boolean;
  onRestart: () => Promise<void>;
  onPreview: () => void;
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
      <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Ações do estúdio">
        <Button variant="outline" size="icon" className="size-11 rounded-xl" type="button" aria-label="Prévia do convite" title="Prévia do convite" disabled={props.busy || restarting} onClick={props.onPreview}>
          <Eye aria-hidden="true" className="size-5"/>
        </Button>
        <Button variant="ghost" size="icon" className="size-11 rounded-xl" type="button" aria-label="Começar do zero" title="Começar do zero" disabled={props.busy || restarting} onClick={() => { setError(""); setConfirm(true); }}>
          <RotateCcw aria-hidden="true" className="size-5"/>
        </Button>
      </div>
    </div>
    {(props.localError || props.message || props.needsReconnect) && <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
      {props.localError && <p role="alert" className="text-app-danger-ink">Não foi possível salvar neste navegador.</p>}
      {props.message && <p role="alert" className="text-app-danger-ink">{props.message}</p>}
      {props.needsReconnect && <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>Reconectar salvamento</Button>}
    </div>}
    <Dialog open={confirm} onOpenChange={open => { if (!restarting) setConfirm(open); }}>
      <DialogContent showCloseButton={!restarting}>
        <DialogHeader><DialogTitle>Começar do zero?</DialogTitle>
          <DialogDescription>Ao confirmar, os dados, a foto e as personalizações deste rascunho serão apagados, e você voltará à primeira etapa. Essa ação não poderá ser desfeita.{props.editing ? " Se o convite já estiver publicado, a versão pública, as respostas e os presentes já reservados ou recebidos serão preservados." : ""}</DialogDescription></DialogHeader>
        {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={restarting} onClick={() => setConfirm(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" disabled={restarting} onClick={() => void restart()}>{restarting ? "Reiniciando…" : "Limpar e recomeçar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
