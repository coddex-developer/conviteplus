"use client";

import { useRef } from "react";
import { Bold, Heading2, Italic, List, Quote } from "lucide-react";
import { MarkdownContent } from "@/components/ui/markdown-content";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  required?: boolean;
};

const toolbarItems = [
  { label: "Negrito", prefix: "**", suffix: "**", Icon: Bold },
  { label: "Itálico", prefix: "*", suffix: "*", Icon: Italic },
  { label: "Título", prefix: "## ", suffix: "", Icon: Heading2 },
  { label: "Lista", prefix: "- ", suffix: "", Icon: List },
  { label: "Citação", prefix: "> ", suffix: "", Icon: Quote },
] as const;

export function MarkdownTextarea({
  id,
  label,
  value,
  onChange,
  maxLength,
  required = false,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function insertMarkdown(prefix: string, suffix: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selection = value.slice(start, end);
    const inserted = `${prefix}${selection}${suffix}`;
    const nextValue = `${value.slice(0, start)}${inserted}${value.slice(end)}`;
    onChange(nextValue);

    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + prefix.length + (selection ? selection.length + suffix.length : 0);
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="overflow-hidden rounded-xl border border-input bg-background transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10">
        <div
          aria-label="Formatação do aviso"
          className="flex flex-wrap gap-1 border-b border-border/70 bg-muted/30 p-2"
          role="toolbar"
        >
          {toolbarItems.map(({ label: itemLabel, prefix, suffix, Icon }) => (
            <button
              aria-label={itemLabel}
              className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              key={itemLabel}
              onClick={() => insertMarkdown(prefix, suffix)}
              onMouseDown={(event) => event.preventDefault()}
              title={itemLabel}
              type="button"
            >
              <Icon aria-hidden="true" className="size-4" />
            </button>
          ))}
        </div>
        <textarea
          className="min-h-28 w-full resize-y bg-transparent px-3.5 py-3 text-sm leading-6 outline-none"
          id={id}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          ref={textareaRef}
          required={required}
          value={value}
        />
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <p>Use **negrito**, *itálico*, títulos, listas ou citações.</p>
        <span className="shrink-0">
          {value.length}/{maxLength}
        </span>
      </div>
      <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
        <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Pré-visualização
        </p>
        {value.trim() ? (
          <MarkdownContent content={value} />
        ) : (
          <p className="text-sm text-muted-foreground">
            A formatação do aviso aparecerá aqui.
          </p>
        )}
      </div>
    </div>
  );
}
