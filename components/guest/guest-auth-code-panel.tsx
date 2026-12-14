"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerificationCodeInput } from "@/components/auth/verification-code-input";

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
      <div className="mt-5 flex items-center justify-center gap-2 text-xs text-app-ink-muted">
        <Clock3 aria-hidden="true" className="size-4 shrink-0" />
        <span className={codeExpired ? "font-medium text-app-danger-ink" : ""}>
          {codeExpired ? "Código expirado" : "Válido por " + formatCountdown(expiresInMs)}
        </span>
      </div>
      <span className="sr-only" role="status">{codeExpired ? "O código expirou. Solicite um novo código para continuar." : "O código está dentro do prazo de validade."}</span>

      <form className="mt-5 space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2 text-sm font-medium text-app-ink">
          {codeLabel}
          <VerificationCodeInput
            ref={input}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            autoFocus
            onValueChange={onCodeChange}
            value={code}
          />
        </label>
        {error && <p id={errorId} role="alert" className="text-sm text-app-danger-ink">{error}</p>}

        <Button
          className="h-11 w-full"
          disabled={submitting || resending || codeExpired || code.length !== 6}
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

      <div className="mt-4 space-y-1 text-center">
        <div className="flex flex-wrap items-center justify-center gap-x-1 text-sm text-app-ink-muted">
          <span>Não recebeu o código?</span>
          <Button
            className="px-1 text-app-brand-ink"
            disabled={!canResend || submitting}
            onClick={onResend}
            size="sm"
            type="button"
            variant="ghost"
          >
            {resending ? "Reenviando..." : resendBlocked ? "Reenviar em " + formatCountdown(resendInMs) : "Reenviar código"}
          </Button>
        </div>
        <p className="text-xs leading-5 text-app-ink-muted">{resendSummary} Confira também a caixa de spam.</p>
      </div>
    </>
  );
}
