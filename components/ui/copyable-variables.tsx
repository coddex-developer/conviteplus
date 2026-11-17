"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { copyTextToClipboard } from "@/lib/clipboard";

export type CopyableVariable = {
  name: string;
  description?: string;
};

type CopyableVariablesProps = {
  variables: readonly CopyableVariable[];
  title?: string;
  hint?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  /** Permite que cada tela defina um id próprio e evite empilhar toasts. */
  toastId?: string;
};

/**
 * Lista de variáveis de e-mail copiáveis individualmente. Cada chip copia o
 * token (`{{nome}}`) ao clique, confirma visualmente e dispara um toast.
 * Compartilhado entre o aviso em massa e os modelos de e-mail.
 */
export function CopyableVariables({
  variables,
  title = "Variáveis disponíveis",
  hint = "Clique para copiar",
  description,
  className,
  toastId = "copy-email-variable",
}: CopyableVariablesProps) {
  const [copiedName, setCopiedName] = React.useState<string | null>(null);
  const timeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  async function handleCopy(variable: CopyableVariable) {
    const token = `{{${variable.name}}}`;
    const copied = await copyTextToClipboard(token);

    if (!copied) {
      toast.error("Não foi possível copiar a variável", {
        description: `Copie manualmente: ${token}`,
      });
      return;
    }

    setCopiedName(variable.name);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => setCopiedName(null), 1600);

    toast.success("Variável copiada", {
      description: variable.description
        ? `${token} · ${variable.description}`
        : token,
      id: toastId,
    });
  }

  return (
    <div
      className={cn(
        "rounded-app-xl border border-app-line bg-app-surface-muted/60 p-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs font-semibold text-app-ink">{title}</p>
        {hint ? (
          <span className="text-[11px] text-app-ink-muted">{hint}</span>
        ) : null}
      </div>

      <ul className="mt-2 flex flex-wrap gap-1.5">
        {variables.map((variable) => {
          const token = `{{${variable.name}}}`;
          const copied = copiedName === variable.name;

          return (
            <li key={variable.name}>
              <button
                aria-label={`Copiar variável ${token}${
                  variable.description ? ` — ${variable.description}` : ""
                }`}
                className={cn(
                  "group inline-flex items-center gap-1.5 rounded-app-md border px-2 py-1 text-[11px] transition outline-none focus-visible:ring-4 focus-visible:ring-app-brand/25",
                  copied
                    ? "border-app-success/40 bg-app-success-soft text-app-success-ink"
                    : "border-app-line bg-app-surface text-app-ink hover:border-app-brand/40 hover:text-app-brand-ink",
                )}
                onClick={() => void handleCopy(variable)}
                title={
                  variable.description
                    ? `${token} — ${variable.description}`
                    : token
                }
                type="button"
              >
                <code className="font-mono">{token}</code>
                {copied ? (
                  <Check aria-hidden="true" className="size-3.5" />
                ) : (
                  <Copy
                    aria-hidden="true"
                    className="size-3.5 opacity-60 transition group-hover:opacity-100"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {description ? (
        <div className="mt-2 text-xs leading-5 text-app-ink-muted">
          {description}
        </div>
      ) : null}
    </div>
  );
}
