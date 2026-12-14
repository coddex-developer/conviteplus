"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import {
  GuestAuthLoading,
  GuestAuthShell,
} from "@/components/guest/guest-auth-shell";
import { GuestAuthCodePanel } from "@/components/guest/guest-auth-code-panel";
import { buttonVariants } from "@/components/ui/button";
import {
  clearGuestLoginDraft,
  readGuestLoginDraft,
  writeGuestLoginDraft,
  type GuestLoginDraft,
  type LoginRole,
} from "@/lib/guest-login";

const CODE_TTL_SECONDS = 600;
const RESEND_COOLDOWN_SECONDS = 60;

export function GuestLoginCodeForm({ returnTo, role = "guest" }: { returnTo: string; role?: LoginRole }) {
  const organizer = role === "organizer";
  const loginHref = organizer && returnTo === "/organizador"
    ? "/entrar"
    : `${organizer ? "/entrar" : "/convidado/entrar"}?next=${encodeURIComponent(returnTo)}`;
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<GuestLoginDraft | null>(null);
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [resendError, setResendError] = useState("");

  useEffect(() => {
    const loadTimer = window.setTimeout(() => {
      const stored = readGuestLoginDraft(role);
      setDraft(stored);
      if (stored) {
        setExpiresAt(stored.expiresAt);
        setResendAt(stored.resendAt);
      }
      setReady(true);
    }, 0);

    return () => window.clearTimeout(loadTimer);
  }, [role]);

  async function submitCode(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!draft || submitting || resending || expiresAt <= Date.now()) return;
    setCodeError("");
    if (code.length !== 6) {
      setCodeError("Digite o código de 6 dígitos enviado ao seu e-mail.");
      toast.error("Digite o código de 6 dígitos");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(organizer ? "/api/organizador/auth" : "/api/guest/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(organizer ? { email: draft.email, code } : { email: draft.email, code, purpose: "login" }),
      });
      const data = (await response.json()) as { message?: string; code?: string };
      if (response.status === 403 && data.code === "account_suspended") {
        clearGuestLoginDraft(role);
        window.location.replace("/conta/suspensa?tipo=" + role);
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Código inválido.");
      }
      clearGuestLoginDraft(role);
      toast.success("Acesso liberado", {
        description: organizer ? "Abrindo sua área de organizador." : "Abrindo sua área de convidado.",
      });
      // Recarrega a página inteira para o servidor enxergar o cookie de sessão
      // recém-criado e liberar o acesso ao dashboard via SSR.
      window.location.replace(returnTo);
    } catch (error) {
      setCodeError(error instanceof Error ? error.message : "Tente novamente.");
      toast.error("Não foi possível entrar", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
      setSubmitting(false);
    }
  }

  async function resendCode() {
    if (!draft || resending || submitting || resendAt > Date.now()) return;
    setResendError("");
    setResending(true);
    try {
      const requestedAt = Date.now();
      const response = await fetch(organizer ? "/api/organizador/auth/codigo" : "/api/guest/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(organizer ? { email: draft.email } : { email: draft.email, purpose: "login" }),
      });
      const data = (await response.json()) as {
        message?: string;
        expiresInSec?: number;
        retryAfterSec?: number;
      };
      if (!response.ok) {
        if (typeof data.retryAfterSec === "number") {
          setResendAt(Date.now() + data.retryAfterSec * 1000);
        }
        throw new Error(data.message ?? "Não foi possível reenviar o código.");
      }

      const nextExpiresAt =
        requestedAt + (data.expiresInSec ?? CODE_TTL_SECONDS) * 1000;
      const nextResendAt =
        requestedAt + (data.retryAfterSec ?? RESEND_COOLDOWN_SECONDS) * 1000;
      const updated: GuestLoginDraft = {
        ...draft,
        expiresAt: nextExpiresAt,
        resendAt: nextResendAt,
      };

      setExpiresAt(nextExpiresAt);
      setResendAt(nextResendAt);
      setCode("");
      setCodeError("");
      setDraft(updated);
      writeGuestLoginDraft(updated, role);
      if (!organizer) toast.success("Novo código enviado", {
        description: "Confira sua caixa de entrada.",
      });
    } catch (error) {
      setResendError(error instanceof Error ? error.message : "Tente novamente.");
      toast.error("Não foi possível reenviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setResending(false);
    }
  }

  if (!ready) {
    return <GuestAuthLoading label="Carregando acesso..." />;
  }

  if (!draft) {
    return (
      <GuestAuthShell organizer={organizer}>
        <p className="text-[11px] font-semibold tracking-[0.16em] text-app-brand uppercase">
          Acesso por e-mail
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Não encontramos sua solicitação
        </h1>
        <p className="mt-2 text-sm leading-6 text-app-ink-muted">
          Sua solicitação pode ter expirado. Informe seu e-mail novamente para
          receber um novo código de acesso.
        </p>
        <Link
          className={buttonVariants({ size: "lg", className: "mt-6 w-full" })}
          href={loginHref}
        >
          Voltar para o login
        </Link>
      </GuestAuthShell>
    );
  }

  return (
    <GuestAuthShell organizer={organizer}>
      <div className="flex size-12 items-center justify-center rounded-app-xl bg-app-brand-soft text-app-brand-ink">
        <MailCheck aria-hidden="true" className="size-6" />
      </div>
      <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">Confirme seu e-mail</h1>
      <p className="mt-2 text-sm leading-6 text-app-ink-muted">
        {organizer ? "Se o e-mail estiver cadastrado, você receberá um código de 6 dígitos em" : "Enviamos um código de 6 dígitos para"}
      </p>
      <p className="mt-1 break-all text-sm font-semibold text-app-ink">{draft.email}</p>
      <Link className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-app-brand-ink underline" href={loginHref}>Alterar e-mail</Link>

      <GuestAuthCodePanel
        code={code}
        codeLabel="Código de acesso"
        expiresAt={expiresAt}
        expiredLabel="Código expirado"
        onCodeChange={value => { setCode(value); setCodeError(""); }}
        onResend={() => void resendCode()}
        onSubmit={submitCode}
        resendAt={resendAt}
        resending={resending}
        submitLabel="Confirmar acesso"
        submitting={submitting}
        submittingLabel="Verificando..."
        error={codeError}
      />
      {resendError && <p role="alert" className="mt-3 text-sm text-app-danger-ink">{resendError}</p>}

      <Link
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-app-ink-muted transition hover:text-app-ink"
        href={loginHref}
      >
        <ArrowLeft className="size-4" />
        Voltar para o login
      </Link>
    </GuestAuthShell>
  );
}
