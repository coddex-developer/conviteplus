"use client";

import { EditorToolbar } from "@/components/ui/rich-text/editor-toolbar";
import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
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
    enableInputRules: false,
    enablePasteRules: false,
    content: initial,
    editable: !disabled,
    editorProps: {
      attributes: { id, role: "textbox", "aria-label": "Descrição", "aria-multiline": "true", "aria-describedby": id + "-count", class: "cp-rich-content cp-simple-editor-content prose max-w-none outline-none" },
    },
    onUpdate: ({ editor }) => {
      const next = encodePlanDocument(editor.getJSON());
      if (!next) return;
      setCount(next.description.length);
      onChange(next.description, next.descriptionRich);
    },
  });
  useEffect(() => { if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false); }, [editor, disabled]);

  return <div className="min-w-0 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-app-ink">Descrição</label>
      <span id={id + "-count"} className="text-xs tabular-nums text-app-ink-muted">{count}/{PLAN_DESCRIPTION_LIMIT}</span>
    </div>
    <div className="cp-simple-editor">
      {editor && !disabled && <EditorToolbar editor={editor} label="Formatação da descrição" />}
      {editor ? <EditorContent editor={editor} /> : <div className="cp-simple-editor-content text-sm text-app-ink-muted">Preparando editor…</div>}
    </div>
  </div>;
}
