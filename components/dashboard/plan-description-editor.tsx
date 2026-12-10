"use client";

import { ControlButton } from "@/components/ui/controls";
import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Bold, Italic, Underline, Strikethrough, List } from "lucide-react";
import { decodePlanDocument, encodePlanDocument, planDocumentFromLegacy, validatePlanDocument, PLAN_DESCRIPTION_LIMIT } from "@/lib/billing/plan-description";
import { richTextToPlain } from "@/lib/rich-text/document";

type Props = { id: string; description: string; rich?: string | null; disabled: boolean; onChange: (description: string, rich: string) => void };

export function PlanDescriptionEditor({ id, description, rich, disabled, onChange }: Props) {
  const [initial] = useState(() => decodePlanDocument(rich) ?? planDocumentFromLegacy(description));
  const [count, setCount] = useState(() => richTextToPlain(initial).length);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: false }),
      Placeholder.configure({ placeholder: "Destaque os benefícios do plano..." }),
      Extension.create({
        name: "planContentGuard",
        addProseMirrorPlugins() {
          return [new Plugin({ filterTransaction(transaction) {
            return !transaction.docChanged || Boolean(validatePlanDocument(transaction.doc.toJSON()));
          } })];
        },
      }),
    ],
    content: initial,
    editable: !disabled,
    editorProps: {
      attributes: { id, role: "textbox", "aria-label": "Descrição", "aria-multiline": "true", "aria-describedby": id + "-count", class: "cp-rich-content prose max-w-none min-h-24 px-3 py-3 text-base outline-none" },
    },
    onUpdate: ({ editor }) => {
      const next = encodePlanDocument(editor.getJSON());
      if (!next) return;
      setCount(next.description.length);
      onChange(next.description, next.descriptionRich);
    },
  });
  useEffect(() => { if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false); }, [editor, disabled]);

  const items = editor ? [
    { label: "Negrito", Icon: Bold, active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { label: "Itálico", Icon: Italic, active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { label: "Sublinhado", Icon: Underline, active: editor.isActive("underline"), run: () => editor.chain().focus().toggleUnderline().run() },
    { label: "Riscado", Icon: Strikethrough, active: editor.isActive("strike"), run: () => editor.chain().focus().toggleStrike().run() },
    { label: "Lista", Icon: List, active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
  ] : [];

  return <div className="min-w-0 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-app-ink">Descrição</label>
      <span id={id + "-count"} className="text-xs tabular-nums text-app-ink-muted">{count}/{PLAN_DESCRIPTION_LIMIT}</span>
    </div>
    <div className="min-w-0 overflow-hidden rounded-app-xl border border-app-line-strong bg-app-surface focus-within:border-app-brand focus-within:ring-2 focus-within:ring-app-brand/15">
      <div role="toolbar" aria-label="Formatação da descrição" className="flex flex-wrap gap-0.5 border-b border-app-line px-2 py-1">
        {items.map(({ label, Icon, active, run }) => <ControlButton key={label} type="button" disabled={disabled} aria-label={label} aria-pressed={active} title={label} onMouseDown={event => event.preventDefault()} onClick={run} className={`grid size-11 shrink-0 place-items-center rounded-app-md focus-visible:outline-2 focus-visible:outline-app-brand disabled:opacity-50 ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted"}`}><Icon className="size-[18px]" aria-hidden="true" /></ControlButton>)}
      </div>
      {editor ? <EditorContent editor={editor} /> : <div className="min-h-24 p-3 text-sm text-app-ink-muted">Preparando editor…</div>}
    </div>
  </div>;
}
