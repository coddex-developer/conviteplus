"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import { FormEvent, useEffect, useState } from "react";
import { Clock3, MailWarning, RefreshCw } from "lucide-react";

function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export type EmailCodePanelProps = {
  code: string;
  onCodeChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
  /** Rótulo do campo de código. */
  codeLabel: string;
  /** Texto do botão quando o código ainda pode ser enviado. */
  submitLabel: string;
  /** Texto do botão enquanto a verificação acontece. */
  submittingLabel: string;
  /** Texto do botão quando o código expirou. */
  expiredLabel: string;
  /** Momento (epoch ms) em que o código expira. 0 = carregando. */
  expiresAt: number;
  /** Momento (epoch ms) a partir do qual um novo reenvio é permitido. */
  resendAt: number;
  resending: boolean;
  onResend: () => void;
  /**
   * Reenvios restantes na janela atual. Envie `null` quando o fluxo não tiver
   * um limite fixo de reenvios.
   */
  remainingResends?: number | null;
};

/**
 * Bloco de verificação por código: contador de expiração, campo de 6 dígitos,
 * envio e reenvio. Reaproveitado pela confirmação de presença no convite e pelo
 * acesso do convidado por e-mail.
 */
export function EmailCodePanel({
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
}: EmailCodePanelProps) {
  const [now, setNow] = useState(() => Date.now());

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
        className={`mt-4 flex items-center gap-3 rounded-2xl border p-4 ${
          codeExpired
            ? "border-app-danger/30 bg-app-danger/10"
            : "border-primary/20 bg-primary/5"
        }`}
      >
        <Clock3
          className={`size-5 shrink-0 ${
            codeExpired ? "text-app-danger-ink" : "text-primary"
          }`}
        />
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {codeExpired ? "Código expirado" : "Tempo para usar o código"}
          </p>
          <p
            aria-live="polite"
            className={`font-mono text-2xl font-semibold tabular-nums ${
              codeExpired ? "text-app-danger-ink" : "text-foreground"
            }`}
          >
            {formatCountdown(codeExpired ? 0 : expiresInMs)}
          </p>
        </div>
      </div>

      <form className="mt-5 space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2 text-sm font-medium">
          {codeLabel}
          <ControlInput
            autoComplete="one-time-code"
            autoFocus
            className="h-12 w-full rounded-xl border border-input bg-background px-3.5 text-center text-xl tracking-[0.5em] outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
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

        <ControlButton
          className="h-12 w-full rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90 disabled:opacity-60"
          disabled={submitting || codeExpired || code.length !== 6}
          type="submit"
        >
          {submitting
            ? submittingLabel
            : codeExpired
              ? expiredLabel
              : submitLabel}
        </ControlButton>
      </form>

      <div className="mt-5 rounded-2xl border border-border/70 bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Não recebeu o código?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {resendSummary}
            </p>
          </div>
          <ControlButton
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canResend}
            onClick={onResend}
            type="button"
          >
            <RefreshCw className={`size-4 ${resending ? "animate-spin" : ""}`} />
            {resending
              ? "Reenviando..."
              : resendBlocked
                ? `Reenviar em ${formatCountdown(resendInMs)}`
                : "Reenviar código"}
          </ControlButton>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <MailWarning className="mt-0.5 size-4 shrink-0" />
          Se o e-mail não chegar, verifique a caixa de spam ou lixo eletrônico
          antes de reenviar.
        </p>
      </div>
    </>
  );
}
