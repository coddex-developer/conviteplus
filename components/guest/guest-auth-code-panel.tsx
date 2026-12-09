"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Clock3, MailWarning, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export type GuestAuthCodePanelProps = {
  code: string;
  onCodeChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
  codeLabel: string;
  submitLabel: string;
  submittingLabel: string;
  expiredLabel: string;
  expiresAt: number;
  resendAt: number;
  resending: boolean;
  onResend: () => void;
  remainingResends?: number | null;
  error?: string;
};

/**
 * Painel de código de acesso do convidado, no visual v2.
 *
 * O fluxo de confirmação do convite continua usando `EmailCodePanel`, que não
 * é afetado por este componente.
 */
export function GuestAuthCodePanel({
  code,
  onCodeChange,
  onSubmit,
  submitting,
  codeLabel,
  submitLabel,
  submittingLabel,
  expiredLabel,
  expiresAt,
  resendAt,
  resending,
  onResend,
  remainingResends = null,
  error,
}: GuestAuthCodePanelProps) {
  const [now, setNow] = useState(() => Date.now());
  const errorId = useId(), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (error) input.current?.focus(); }, [error]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const expiresInMs = expiresAt - now;
  const codeExpired = expiresAt > 0 && expiresInMs <= 0;
  const resendInMs = resendAt - now;
  const resendBlocked = resendInMs > 0;
  const canResend = !resending && !resendBlocked;

  const resendSummary =
    remainingResends === null
      ? "Você pode solicitar um novo código a cada minuto."
      : remainingResends > 0
        ? `${remainingResends} reenvio(s) restante(s) nesta janela de 2 minutos.`
        : "Limite de 3 reenvios a cada 2 minutos atingido.";

  return (
    <>
      <div
        className={`mt-5 flex items-center gap-3 rounded-app-xl border p-4 ${
          codeExpired
            ? "border-app-danger/30 bg-app-danger-soft"
            : "border-app-brand/20 bg-app-brand-soft"
        }`}
      >
        <Clock3
          className={`size-5 shrink-0 ${
            codeExpired ? "text-app-danger-ink" : "text-app-brand-ink"
          }`}
        />
        <div>
          <p className="text-xs font-medium text-app-ink-muted">
            {codeExpired ? "Código expirado" : "Tempo para usar o código"}
          </p>
          <p
            className={`font-mono text-2xl font-semibold tabular-nums ${
              codeExpired ? "text-app-danger-ink" : "text-app-ink"
            }`}
          >
            {formatCountdown(codeExpired ? 0 : expiresInMs)}
          </p>
        </div>
      </div>
      <span className="sr-only" role="status">{codeExpired ? "O código expirou. Solicite um novo código para continuar." : "O código está dentro do prazo de validade."}</span>

      <form className="mt-5 space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2 text-sm font-medium text-app-ink">
          {codeLabel}
          <Input
            ref={input}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            autoComplete="one-time-code"
            autoFocus
            className="h-12 text-center text-xl tracking-[0.5em]"
            inputMode="numeric"
            maxLength={6}
            onChange={(event) =>
              onCodeChange(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="000000"
            required
            value={code}
          />
        </label>
        {error && <p id={errorId} role="alert" className="text-sm text-app-danger-ink">{error}</p>}

        <Button
          className="h-11 w-full"
          disabled={submitting || codeExpired || code.length !== 6}
          size="lg"
          type="submit"
        >
          {submitting
            ? submittingLabel
            : codeExpired
              ? expiredLabel
              : submitLabel}
        </Button>
      </form>

      <div className="mt-5 rounded-app-xl border border-app-line bg-app-surface-muted/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-app-ink">
              Não recebeu o código?
            </p>
            <p className="mt-0.5 text-xs text-app-ink-muted">{resendSummary}</p>
          </div>
          <Button
            className="shrink-0"
            disabled={!canResend}
            onClick={onResend}
            size="sm"
            type="button"
            variant="outline"
          >
            <RefreshCw aria-hidden="true" className={`size-4 ${resending ? "animate-spin motion-reduce:animate-none" : ""}`} />
            {resending
              ? "Reenviando..."
              : resendBlocked
                ? `Reenviar em ${formatCountdown(resendInMs)}`
                : "Reenviar código"}
          </Button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-app-ink-muted">
          <MailWarning className="mt-0.5 size-4 shrink-0" />
          Se o e-mail não chegar, verifique a caixa de spam ou lixo eletrônico
          antes de reenviar.
        </p>
      </div>
    </>
  );
}
