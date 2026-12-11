"use client";

import { useRef } from "react";
import { ControlButton } from "@/components/ui/controls";
import { basicTextFormats } from "@/components/ui/rich-text/editor-toolbar";

type Props = {
  id: string; label: string; value: string; onChange: (value: string) => void;
  maxLength: number; minLength?: number; required?: boolean; variant?: "default" | "plan";
  disabled?: boolean; name?: string; rows?: number; placeholder?: string; hideLabel?: boolean;
};

export function MarkdownTextarea({ id, label, value, onChange, maxLength, minLength, required = false,
  variant = "default", disabled = false, name, rows = 4, placeholder, hideLabel = false }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  function toggleMarkdown(prefix: string) {
    const textarea = textareaRef.current;
    if (!textarea || disabled) return;
    const { selectionStart: start, selectionEnd: end } = textarea;
    const selection = value.slice(start, end);
    const wrapped = start >= prefix.length && value.slice(start - prefix.length, start) === prefix && value.slice(end, end + prefix.length) === prefix;
    const next = wrapped
      ? value.slice(0, start - prefix.length) + selection + value.slice(end + prefix.length)
      : value.slice(0, start) + prefix + selection + prefix + value.slice(end);
    if (next.length > maxLength) return;
    onChange(next);
    const cursor = wrapped ? start - prefix.length : start + prefix.length;
    window.requestAnimationFrame(() => {
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(cursor, cursor + selection.length);
    });
  }
  return <div className="min-w-0 space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      {!hideLabel && <label htmlFor={id} className="text-sm font-medium text-app-ink">{label}</label>}
      <span id={id + "-count"} className="ml-auto text-xs tabular-nums text-app-ink-muted">{value.length}/{maxLength}</span>
    </div>
    <div className="cp-simple-editor">
      {!disabled && <div role="toolbar" aria-label={"Formatação: " + label} className="cp-simple-editor-toolbar">
        {basicTextFormats.map(({ label: name, prefix, Icon }) =>
          <ControlButton type="button" key={name} aria-label={name} title={name} onMouseDown={event => event.preventDefault()}
            onClick={() => toggleMarkdown(prefix)} className="cp-simple-editor-tool"><Icon size={19} aria-hidden="true" /></ControlButton>)}
      </div>}
      <textarea ref={textareaRef} id={id} name={name} rows={rows} value={value} required={required} minLength={minLength}
        maxLength={maxLength} disabled={disabled} aria-describedby={id + "-count"}
        placeholder={placeholder ?? (variant === "plan" ? "Destaque os benefícios do plano..." : undefined)}
        className="cp-simple-editor-content cp-simple-editor-textarea"
        onChange={event => onChange(event.target.value)} />
    </div>
  </div>;
}
