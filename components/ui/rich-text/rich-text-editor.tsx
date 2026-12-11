"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import Placeholder from "@tiptap/extension-placeholder";
import { Plugin } from "@tiptap/pm/state";
import { richTextExtensions } from "./extensions";
import { EditorToolbar } from "./editor-toolbar";
import { richDocumentFromLegacy, richTextToPlain, validateRichDocument, RICH_TEXT_LIMIT, type RichDocument } from "@/lib/rich-text/document";

type Props = {
  id: string; label: string; value?: RichDocument | null; fallback?: string;
  onChange: (doc: RichDocument, text: string) => void;
  placeholder?: string; maxLength?: number; disabled?: boolean;
  // Retained for compatibility with callers; the simplified editor no longer inserts images or action blocks.
  saveState?: string; allowImages?: boolean; actionTarget?: "#invitation-rsvp-title" | "#ticket-purchase";
};

export function RichTextEditor({ id, label, value, fallback = "", onChange, placeholder = "Escreva sua mensagem…", maxLength = RICH_TEXT_LIMIT, disabled = false }: Props) {
  const [initial] = useState(() => richDocumentFromLegacy(value, fallback));
  const [count, setCount] = useState(() => richTextToPlain(initial).length);
  const last = useRef(JSON.stringify(initial)), changeRef = useRef(onChange);
  useLayoutEffect(() => { changeRef.current = onChange; }, [onChange]);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    // Preserve the full document schema to read existing rich content without loss.
    // New formatting is restricted to the four visible controls; no slash menu or floating toolbar.
    extensions: [...richTextExtensions(), Placeholder.configure({ placeholder }),
      Extension.create({ name: "conviteplusContentGuard", addProseMirrorPlugins() {
        return [new Plugin({ filterTransaction(tr) {
          return !tr.docChanged || Boolean(validateRichDocument(tr.doc.toJSON(), maxLength));
        } })];
      } })],
    enableInputRules: false,
    enablePasteRules: false,
    content: initial,
    editable: !disabled,
    editorProps: {
      attributes: { id, role: "textbox", "aria-label": label, "aria-multiline": "true", "aria-describedby": id + "-count",
        class: "cp-rich-content cp-simple-editor-content prose max-w-none outline-none" },
      // Avoid inserting new image files through paste/drop. Existing image nodes remain readable.
      handlePaste(_view, event) {
        if (Array.from(event.clipboardData?.files ?? []).some(file => file.type.startsWith("image/"))) { event.preventDefault(); return true; }
        return false;
      },
      handleDrop(_view, event, _slice, moved) {
        if (!moved && event.dataTransfer?.files.length) { event.preventDefault(); return true; }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      const next = validateRichDocument(editor.getJSON(), maxLength);
      if (!next) return;
      const signature = JSON.stringify(next);
      if (signature === last.current) return;
      last.current = signature;
      const text = richTextToPlain(next);
      setCount(text.length);
      changeRef.current(next, text);
    },
  });
  useEffect(() => { if (editor && editor.isEditable === disabled) editor.setEditable(!disabled, false); }, [editor, disabled]);
  useEffect(() => {
    if (!editor) return;
    const next = richDocumentFromLegacy(value, fallback), signature = JSON.stringify(next);
    if (signature === last.current) return;
    last.current = signature;
    if (JSON.stringify(editor.getJSON()) !== signature) editor.commands.setContent(next, { emitUpdate: false });
    setCount(richTextToPlain(next).length);
  }, [editor, value, fallback]);

  return <div className="min-w-0 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-app-ink">{label}</label>
      <span id={id + "-count"} className="shrink-0 text-xs tabular-nums text-app-ink-muted">{count}/{maxLength}</span>
    </div>
    <div className="cp-simple-editor">
      {editor ? <>
        {!disabled && <EditorToolbar editor={editor} />}
        <EditorContent editor={editor} />
      </> : <div className="cp-simple-editor-content text-sm text-app-ink-muted">Preparando editor…</div>}
    </div>
  </div>;
}
