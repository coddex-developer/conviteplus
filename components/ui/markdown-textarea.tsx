"use client";

import { useRef } from "react";
import { Bold, Heading2, Italic, List, Quote, Strikethrough, Underline } from "lucide-react";
import { MarkdownContent } from "@/components/ui/markdown-content";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  required?: boolean;
  variant?: "default" | "plan";
  disabled?: boolean;
};

const toolbarItems = [
  { label: "Negrito", prefix: "**", suffix: "**", Icon: Bold },
  { label: "Itálico", prefix: "*", suffix: "*", Icon: Italic },
  { label: "Título", prefix: "## ", suffix: "", Icon: Heading2 },
  { label: "Lista", prefix: "- ", suffix: "", Icon: List },
  { label: "Citação", prefix: "> ", suffix: "", Icon: Quote },
] as const;

const planToolbarItems = [
  toolbarItems[0],
  toolbarItems[1],
  { label: "Sublinhado", prefix: "++", suffix: "++", Icon: Underline },
  { label: "Riscado", prefix: "~~", suffix: "~~", Icon: Strikethrough },
  toolbarItems[3],
] as const;

export function MarkdownTextarea({
  id,
  label,
  value,
  onChange,
  maxLength,
  required = false,
  variant = "default",
  disabled = false,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const plan = variant === "plan";

  function insertMarkdown(prefix: string, suffix: string) {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selection = value.slice(start, end);
    const listPrefix = plan && prefix === "- " ? (start > 0 && value[start - 1] !== "\n" ? "\n- " : "- ") : prefix;
    const inserted = `${listPrefix}${selection}${suffix}`;
    const nextValue = `${value.slice(0, start)}${inserted}${value.slice(end)}`;
    if (nextValue.length > maxLength) return;
    onChange(nextValue);

    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + listPrefix.length;
      textarea.setSelectionRange(cursor, cursor + selection.length);
    });
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-app-ink" htmlFor={id}>
        {label}
      </label>
      <div className={plan ? "overflow-hidden rounded-app-xl border border-app-line-strong bg-app-surface transition focus-within:border-app-brand focus-within:ring-4 focus-within:ring-app-brand/10" : "overflow-hidden rounded-xl border border-input bg-background transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10"}>
        <div
          aria-label={`Formatação: ${label}`}
          className={plan ? "flex flex-wrap gap-1 border-b border-app-line bg-app-surface p-2" : "flex flex-wrap gap-1 border-b border-border/70 bg-muted/30 p-2"}
          role="toolbar"
        >
          {(plan ? planToolbarItems : toolbarItems).map(({ label: itemLabel, prefix, suffix, Icon }) => (
            <button
              aria-label={itemLabel}
              className={plan ? "inline-flex size-11 items-center justify-center rounded-lg text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink focus-visible:outline-2 focus-visible:outline-app-brand disabled:opacity-50" : "inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"}
              disabled={disabled}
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
          className={plan ? "block min-h-28 w-full resize-y bg-transparent px-3.5 py-3 text-base leading-6 text-app-ink outline-none" : "min-h-28 w-full resize-y bg-transparent px-3.5 py-3 text-sm leading-6 outline-none"}
          disabled={disabled}
          placeholder={plan ? "Destaque os benefícios do plano..." : undefined}
          id={id}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          ref={textareaRef}
          required={required}
          value={value}
        />
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <p>{plan ? "Selecione um trecho e use a barra de formatação." : "Use **negrito**, *itálico*, títulos, listas ou citações."}</p>
        <span className="shrink-0">
          {value.length}/{maxLength}
        </span>
      </div>
      <div className={plan ? "rounded-app-xl border border-app-line bg-app-surface-muted p-3.5" : "rounded-xl border border-border/70 bg-muted/20 p-3.5"}>
        <p className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          {plan ? "Prévia para o cliente" : "Pré-visualização"}
        </p>
        {value.trim() ? (
          <MarkdownContent content={value} variant={variant} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {plan ? "A descrição formatada aparecerá aqui." : "A formatação do aviso aparecerá aqui."}
          </p>
        )}
      </div>
    </div>
  );
}
