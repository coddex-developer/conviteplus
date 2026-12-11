"use client";

import type { Editor } from "@tiptap/react";
import { Bold, Italic, Underline, Strikethrough } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";

export const basicTextFormats = [
  { label: "Negrito", shortcut: "Ctrl+B", mark: "bold", prefix: "**", Icon: Bold },
  { label: "Itálico", shortcut: "Ctrl+I", mark: "italic", prefix: "*", Icon: Italic },
  { label: "Sublinhado", shortcut: "Ctrl+U", mark: "underline", prefix: "++", Icon: Underline },
  { label: "Riscado", shortcut: "", mark: "strike", prefix: "~~", Icon: Strikethrough },
] as const;

export function EditorToolbar({ editor, disabled = false, label = "Formatação do texto" }: { editor: Editor; disabled?: boolean; label?: string }) {
  return <div role="toolbar" aria-label={label} className="cp-simple-editor-toolbar">
    {basicTextFormats.map(({ label: name, shortcut, mark, Icon }) =>
      <ControlButton key={mark} type="button" aria-label={name} title={shortcut ? name + " (" + shortcut + ")" : name}
        aria-pressed={editor.isActive(mark)} disabled={disabled}
        onMouseDown={event => event.preventDefault()}
        onClick={() => editor.chain().focus().toggleMark(mark).run()}
        className="cp-simple-editor-tool">
        <Icon aria-hidden="true" size={19} />
      </ControlButton>
    )}
  </div>;
}
