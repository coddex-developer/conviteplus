"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Eye, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ControlButton } from "@/components/ui/controls";
import { useConfirmAction } from "@/components/ui/use-confirm-action";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_LABELS, renderEmailTemplate, validateEmailTemplate, type EmailRenderVariables, type EmailTemplate, type EmailTemplateKey } from "@/lib/email-notifications";
import { decodeEmailDocument, encodeEmailDocument, isVisualEmailBody, legacyEmailDocument, subjectDocument } from "@/lib/email-template-document";
import { EmailVisualEditor } from "./email-visual-editor";

export function EmailTemplatePreview({ template, variables }: { template: EmailTemplate; variables: EmailRenderVariables }) {
  const preview = useMemo(() => {
    try { return { rendered: renderEmailTemplate(template, variables), error: "" }; }
    catch (error) { return { rendered: null, error: error instanceof Error ? error.message : "Não foi possível gerar a prévia." }; }
  }, [template, variables]);
  return <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background">
    {preview.rendered ? <>
      <div className="min-w-0 border-b border-border px-3 py-2.5 sm:px-4">
        <span className="block text-xs font-medium text-muted-foreground">Assunto</span>
        <p className="mt-1 break-words text-sm font-medium">{preview.rendered.subject || "Sem assunto"}</p>
      </div>
      <iframe title="Prévia do e-mail" sandbox="" srcDoc={preview.rendered.html} className="block h-[28rem] w-full bg-white lg:h-[34rem]" />
    </> : <p role="status" className="p-4 text-sm text-muted-foreground">{preview.error}</p>}
  </div>;
}

function initialVisual(template: EmailTemplate): EmailTemplate {
  if (isVisualEmailBody(template.body)) return { ...template };
  return { subject: template.subject, body: encodeEmailDocument(legacyEmailDocument(template.body)) };
}

type Props = {
  templateKey: EmailTemplateKey;
  initialTemplate: EmailTemplate;
  variables: EmailRenderVariables;
  onClose: () => void;
  onSave: (template: EmailTemplate) => Promise<void>;
};

export function EmailTemplateEditorDialog({ templateKey, initialTemplate, variables, onClose, onSave }: Props) {
  const { confirmAction, confirmationDialog } = useConfirmAction();
  const [original] = useState(() => initialVisual(initialTemplate));
  const [draft, setDraft] = useState(original);
  const [editorInitial, setEditorInitial] = useState(original);
  const [editorVersion, setEditorVersion] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const dirty = draft.subject !== original.subject || draft.body !== original.body || pending;
  const body = useMemo(() => decodeEmailDocument(editorInitial.body), [editorInitial.body]);
  // Do not replace a corrupt stored visual document with an empty editor.
  const ready = body !== null;
  useEffect(() => {
    if (!dirty) return;
    function preventLoss(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [dirty]);

  async function close() {
    if (saving) return;
    if (dirty && !await confirmAction("As alterações que ainda não foram salvas serão descartadas.", { title: "Sair da edição?", confirmLabel: "Descartar", destructive: true })) return;
    onClose();
  }

  async function restore() {
    if (dirty && !await confirmAction("O conteúdo em edição será substituído pelo modelo padrão.", { title: "Usar modelo padrão?", confirmLabel: "Substituir", destructive: true })) return;
    const restored = initialVisual(DEFAULT_EMAIL_TEMPLATES[templateKey]);
    setDraft(restored);
    setEditorInitial(restored);
    setEditorVersion(n => n + 1);
    setIssues([]);
    setPending(false);
  }

  async function save() {
    if (saving || pending) return;
    const validation = validateEmailTemplate(draft, templateKey);
    if (!validation.valid) { setIssues(validation.issues); return; }
    setSaving(true);
    setIssues([]);
    try { await onSave(draft); }
    catch (error) { setIssues([error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente."]); }
    finally { setSaving(false); }
  }

  return <><Dialog open onOpenChange={open => { if (!open) void close(); }}>
    <DialogContent
      viewportClassName="fixed inset-0 z-50 flex items-stretch justify-end p-0 lg:p-3"
      className="flex h-[100dvh] max-h-full w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 lg:h-full lg:w-[min(90vw,1280px)] lg:rounded-2xl lg:border"
      showCloseButton={false}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <DialogTitle>Editar modelo</DialogTitle>
          <DialogDescription className="mt-1 truncate">{EMAIL_TEMPLATE_LABELS[templateKey]}</DialogDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => void restore()}><RotateCcw /> <span className="hidden sm:inline">Usar padrão</span><span className="sm:hidden">Padrão</span></Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
        <section className="min-w-0 px-3 py-4 sm:px-5 lg:min-h-0 lg:overflow-y-auto">
          {ready ? <EmailVisualEditor
            key={editorVersion}
            initialSubject={subjectDocument(editorInitial.subject)}
            initialBody={body}
            samples={variables}
            disabled={saving}
            onPendingChange={setPending}
            onChange={(subject, document) => {
              setDraft({ subject, body: encodeEmailDocument(document) });
              setIssues([]);
            }}
          /> : <div className="space-y-3 rounded-xl border border-border p-4">
            <p role="alert" className="text-sm">Não foi possível abrir este modelo com segurança. Você pode cancelar para preservar o conteúdo salvo ou restaurar o modelo padrão.</p>
            <Button type="button" variant="outline" onClick={() => void restore()}>Restaurar padrão</Button>
          </div>}
          {issues.length > 0 && <div role="alert" className="mt-3 rounded-xl border border-app-line bg-app-danger-soft text-app-danger-ink p-3 text-sm">
            <p className="font-semibold">Revise antes de salvar</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">{issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>
          </div>}
        </section>
        <section className="min-w-0 border-t border-border bg-muted/30 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <ControlButton type="button" aria-expanded={previewOpen} className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold lg:hidden" onClick={() => setPreviewOpen(value => !value)}>
            <Eye className="size-4" /> Prévia do e-mail <ChevronDown className={"ml-auto size-4 transition-transform " + (previewOpen ? "rotate-180" : "")} />
          </ControlButton>
          <div className={(previewOpen ? "block" : "hidden") + " px-3 pb-4 sm:px-5 lg:block lg:py-4"}>
            <div className="mb-3 hidden items-center gap-2 text-sm font-semibold lg:flex"><Eye className="size-4" /> Prévia do e-mail</div>
            <p className="mb-3 text-xs text-muted-foreground">Confira como a mensagem ficará com os dados do convidado. As alterações aparecem automaticamente.</p>
            <EmailTemplatePreview template={draft} variables={variables} />
          </div>
        </section>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-background px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
        {pending && <p className="w-full text-xs text-muted-foreground">Aplique ou cancele a configuração do botão antes de salvar.</p>}
        <Button type="button" variant="outline" disabled={saving} onClick={() => void close()}>Cancelar</Button>
        <Button type="button" disabled={saving || pending || !ready} onClick={() => void save()}><Save /> {saving ? "Salvando..." : "Salvar alterações"}</Button>
      </footer>
    </DialogContent>
  </Dialog>{confirmationDialog}</>;
}
