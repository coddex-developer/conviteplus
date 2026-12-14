"use client";

import { useRef, useState } from "react";
import { Braces, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EMAIL_VARIABLES, type EmailTemplate, type EmailTemplateKey } from "@/lib/email-notifications";
import { copyTextToClipboard } from "@/lib/clipboard";

type Field = "subject" | "body";
type Options = {
  activeKey: EmailTemplateKey;
  activeTemplate: EmailTemplate;
  editingDisabled: boolean;
  updateTemplate: (key: EmailTemplateKey, field: Field, value: string) => void;
};

export function useTemplateVariables({ activeKey, activeTemplate, editingDisabled, updateTemplate }: Options) {
  const [variableTarget, setVariableTarget] = useState<"subject" | "body" | null>(null);
  const [variableSearch, setVariableSearch] = useState("");
  const subjectInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const insertion = useRef({ start: 0, end: 0, key: "confirmed" as EmailTemplateKey });
  const restoreFocus = useRef<"subject" | "body" | null>(null);
  const visibleVariables = EMAIL_VARIABLES.filter(variable => {
    const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return normalize(variable.name + " " + variable.description).includes(normalize(variableSearch.trim()));
  });

  function openVariables(field: "subject" | "body") {
    const input = field === "subject" ? subjectInput.current : bodyInput.current;
    const length = activeTemplate[field].length;
    insertion.current = { start: input?.selectionStart ?? length, end: input?.selectionEnd ?? length, key: activeKey };
    restoreFocus.current = null;
    setVariableSearch("");
    setVariableTarget(field);
  }

  async function chooseVariable(name: string) {
    if (!variableTarget) return;
    const token = `{{${name}}}`;
    if (editingDisabled) {
      const copied = await copyTextToClipboard(token);
      if (copied) toast.success("Variável copiada", { id: "template-variable" });
      else toast.error("Não foi possível copiar. Selecione o código manualmente.");
      return;
    }
    if (insertion.current.key !== activeKey) { setVariableTarget(null); return; }
    const field = variableTarget;
    const value = activeTemplate[field];
    const { start, end } = insertion.current;
    const next = value.slice(0, start) + token + value.slice(end);
    if (next.length > (field === "subject" ? 300 : 10000)) {
      toast.error("Limite de caracteres atingido");
      return;
    }
    updateTemplate(activeKey, field, next);
    restoreFocus.current = field;
    setVariableTarget(null);
    const input = field === "subject" ? subjectInput : bodyInput;
    window.requestAnimationFrame(() => {
      input.current?.setSelectionRange(start + token.length, start + token.length);
    });
  }


  return {
    subjectInput, bodyInput, openVariables,
    dialog: (
      <Dialog open={variableTarget !== null} onOpenChange={open => { if (!open) setVariableTarget(null); }}>
        <DialogContent className="sm:max-w-lg" finalFocus={() => restoreFocus.current === "subject" ? subjectInput.current : restoreFocus.current === "body" ? bodyInput.current : true}>
          <DialogHeader>
            <DialogTitle>{editingDisabled ? "Variáveis disponíveis" : "Inserir variável"}</DialogTitle>
            <DialogDescription>{editingDisabled ? "Escolha um código para copiar." : `Escolha a informação que deseja inserir no ${variableTarget === "subject" ? "assunto" : "texto da mensagem"}. Os dados são preenchidos automaticamente no envio.`}</DialogDescription>
          </DialogHeader>
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><ControlInput aria-label="Buscar variável" placeholder="Buscar por nome ou informação" className="min-h-11 w-full pl-9" value={variableSearch} onChange={event => setVariableSearch(event.target.value)} /></div>
          <div className="grid min-w-0 gap-2">
            {visibleVariables.map(variable => <ControlButton key={variable.name} type="button" onClick={() => void chooseVariable(variable.name)} className="flex min-h-14 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-app-line bg-app-surface px-3 py-2 text-left hover:border-app-brand/40 hover:bg-app-brand-soft"><span className="min-w-0"><span className="block text-sm font-semibold whitespace-normal">{variable.description}</span><code className="block break-all text-xs text-app-ink-muted">{`{{${variable.name}}}`}</code></span><Braces className="size-4 shrink-0 text-app-brand-ink" aria-hidden="true" /></ControlButton>)}
            {visibleVariables.length === 0 && <p className="py-4 text-center text-sm text-app-ink-muted">Nenhuma variável encontrada.</p>}
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setVariableTarget(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  };
}
