"use client";

import Link from "next/link";
import { FormEvent, ReactNode, Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Clock3,
  MailWarning,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { PublicNavbar } from "@/components/public-navbar";
import {
  clearRsvpDraft,
  readRsvpDraft,
  writeRsvpDraft,
  type RsvpDraft,
} from "@/lib/rsvp-draft";

const RESPONSE_LABELS: Record<RsvpDraft["status"], string> = {
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};

function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <p className="text-sm text-muted-foreground">
        Carregando confirmação...
      </p>
    </main>
  );
}

function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-xl">
        <PublicNavbar className="mb-6 border-b border-border/70 pb-4" />
        <div className="rounded-[1.75rem] border border-border/70 bg-card p-6 shadow-xl shadow-primary/5 sm:p-8">
          {children}
        </div>
      </div>
    </main>
  );
}

export default function ConfirmCodePage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ConfirmCodeContent />
    </Suspense>
  );
}

function ConfirmCodeContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const backHref = token
    ? `/convite/${id}?token=${encodeURIComponent(token)}`
    : `/convite/${id}`;

  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<RsvpDraft | null>(null);
  const [eventName, setEventName] = useState("");
  const [code, setCode] = useState("");
  const [now, setNow] = useState(0);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [remainingResends, setRemainingResends] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const loadTimer = window.setTimeout(() => {
      const stored = readRsvpDraft(id);
      setDraft(stored);
      if (stored) {
        setExpiresAt(stored.expiresAt);
        setResendAt(stored.resendAt);
        setRemainingResends(stored.remainingResends);
      }
      setNow(Date.now());
      setReady(true);
    }, 0);

    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(loadTimer);
      window.clearInterval(tick);
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    async function loadEvent() {
      try {
        const response = await fetch(`/api/event/${id}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { eventName?: string };
        if (active && data.eventName) setEventName(data.eventName);
      } catch {
        // O nome do evento é apenas informativo; seguimos sem ele.
      }
    }
    void loadEvent();
    return () => {
      active = false;
    };
  }, [id]);

  const expiresInMs = expiresAt - now;
  const codeExpired = expiresAt > 0 && expiresInMs <= 0;
  const resendInMs = resendAt - now;
  const resendBlocked = resendInMs > 0;
  const canResend = !resending && !resendBlocked;

  async function resendCode() {
    if (!draft || resending || resendBlocked) return;
    setResending(true);
    try {
      const response = await fetch(`/api/rsvp/${id}/code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: draft.email, invitationToken: token }),
      });
      const data = (await response.json()) as {
        message?: string;
        expiresInSec?: number;
        resendAvailableInSec?: number;
        remainingResends?: number;
        retryAfterSec?: number;
      };
      if (!response.ok) {
        if (typeof data.remainingResends === "number") {
          setRemainingResends(data.remainingResends);
        }
        if (typeof data.retryAfterSec === "number") {
          setResendAt(Date.now() + data.retryAfterSec * 1000);
        }
        throw new Error(data.message ?? "Não foi possível reenviar o código.");
      }

      const requestedAt = Date.now();
      const nextExpiresAt = requestedAt + (data.expiresInSec ?? 600) * 1000;
      const nextResendAt =
        requestedAt + (data.resendAvailableInSec ?? 30) * 1000;
      const nextRemaining =
        data.remainingResends ?? Math.max(0, remainingResends - 1);
      const updated: RsvpDraft = {
        ...draft,
        expiresAt: nextExpiresAt,
        resendAt: nextResendAt,
        remainingResends: nextRemaining,
      };

      setExpiresAt(nextExpiresAt);
      setResendAt(nextResendAt);
      setRemainingResends(nextRemaining);
      setNow(requestedAt);
      setCode("");
      setDraft(updated);
      writeRsvpDraft(id, updated);
      toast.success("Novo código enviado", {
        description: "Confira sua caixa de entrada.",
      });
    } catch (error) {
      toast.error("Não foi possível reenviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setResending(false);
    }
  }

  async function submitCode(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!draft || submitting) return;
    if (code.length !== 6) {
      toast.error("Digite o código de 6 dígitos");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/rsvp/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          email: draft.email,
          code,
          status: draft.status,
          companionCount: draft.companionCount,
          invitationToken: token,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        if (data.message?.toLowerCase().includes("expir")) {
          setExpiresAt(Date.now());
        }
        throw new Error(
          data.message ?? "Não foi possível confirmar sua resposta.",
        );
      }
      clearRsvpDraft(id);
      toast.success("Resposta registrada", {
        description: "Abrindo sua área para acompanhar os eventos.",
      });
      window.location.replace("/guest/dashboard");
    } catch (error) {
      toast.error("Não foi possível confirmar sua resposta", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
      setSubmitting(false);
    }
  }

  if (!ready) return <LoadingScreen />;

  if (!token) {
    return (
      <PageShell>
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          Link incompleto
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Não encontramos o link do convite
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Abra novamente o link do convite recebido do organizador para
          confirmar sua presença.
        </p>
        <Link
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          href={`/convite/${id}`}
        >
          Ir para o convite
        </Link>
      </PageShell>
    );
  }

  if (!draft) {
    return (
      <PageShell>
        <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          Confirmação por e-mail
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Não encontramos sua resposta
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sua sessão pode ter expirado. Volte ao convite, escolha sua resposta e
          solicite um novo código de confirmação.
        </p>
        <Link
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          href={backHref}
        >
          Voltar para o convite
        </Link>
      </PageShell>
    );
  }

  const responseSummary =
    draft.status === "confirmed" && draft.companionCount > 0
      ? `${RESPONSE_LABELS[draft.status]} · ${draft.companionCount} acompanhante(s)`
      : RESPONSE_LABELS[draft.status];

  return (
    <PageShell>
      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
        Confirmação por e-mail
      </p>
      <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
        Digite o código para confirmar
      </h1>
      {eventName && (
        <p className="mt-1 text-sm text-muted-foreground">{eventName}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-900">
          <ShieldCheck className="size-4" />
          {responseSummary}
        </span>
      </div>

      <p className="mt-5 text-sm leading-6 text-muted-foreground">
        Enviamos um código de 6 dígitos para{" "}
        <span className="font-semibold text-foreground">{draft.email}</span>.
        Sua resposta escolhida já está guardada.
      </p>

      <div
        className={`mt-4 flex items-center gap-3 rounded-2xl border p-4 ${
          codeExpired
            ? "border-rose-500/30 bg-rose-500/10"
            : "border-primary/20 bg-primary/5"
        }`}
      >
        <Clock3
          className={`size-5 shrink-0 ${
            codeExpired ? "text-rose-700" : "text-primary"
          }`}
        />
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {codeExpired ? "Código expirado" : "Tempo para usar o código"}
          </p>
          <p
            aria-live="polite"
            className={`font-mono text-2xl font-semibold tabular-nums ${
              codeExpired ? "text-rose-700" : "text-foreground"
            }`}
          >
            {formatCountdown(codeExpired ? 0 : expiresInMs)}
          </p>
        </div>
      </div>

      <form className="mt-5 space-y-4" onSubmit={submitCode}>
        <label className="block space-y-2 text-sm font-medium">
          Código de confirmação
          <input
            autoComplete="one-time-code"
            autoFocus
            className="h-12 w-full rounded-xl border border-input bg-background px-3.5 text-center text-xl tracking-[0.5em] outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
            inputMode="numeric"
            maxLength={6}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="000000"
            required
            value={code}
          />
        </label>

        <button
          className="h-12 w-full rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90 disabled:opacity-60"
          disabled={submitting || codeExpired || code.length !== 6}
          type="submit"
        >
          {submitting
            ? "Confirmando..."
            : codeExpired
              ? "Código expirado"
              : "Confirmar resposta"}
        </button>
      </form>

      <div className="mt-5 rounded-2xl border border-border/70 bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Não recebeu o código?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {remainingResends > 0
                ? `${remainingResends} reenvio(s) restante(s) nesta janela de 2 minutos.`
                : "Limite de 3 reenvios a cada 2 minutos atingido."}
            </p>
          </div>
          <button
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-semibold transition hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canResend}
            onClick={() => void resendCode()}
            type="button"
          >
            <RefreshCw className={`size-4 ${resending ? "animate-spin" : ""}`} />
            {resending
              ? "Reenviando..."
              : resendBlocked
                ? `Reenviar em ${formatCountdown(resendInMs)}`
                : "Reenviar código"}
          </button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <MailWarning className="mt-0.5 size-4 shrink-0" />
          Se o e-mail não chegar, verifique a caixa de spam ou lixo eletrônico
          antes de reenviar.
        </p>
      </div>

      <Link
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
        href={backHref}
      >
        <ArrowLeft className="size-4" />
        Voltar para o convite
      </Link>
    </PageShell>
  );
}


