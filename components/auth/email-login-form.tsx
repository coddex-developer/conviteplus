"use client";

import { ControlInput } from "@/components/ui/controls";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { GuestAuthShell } from "@/components/guest/guest-auth-shell";
import { GoogleOrganizerOneTap } from "@/components/auth/google-organizer-one-tap";
import { readGuestLoginDraft, writeGuestLoginDraft, type LoginRole } from "@/lib/guest-login";

const CODE_TTL_SECONDS = 600;
const RESEND_COOLDOWN_SECONDS = 60;

export function GuestLoginForm({
  googleEnabled,
  googleError,
  returnTo,
  role = "guest",
}: {
  googleEnabled: boolean;
  googleError: string | null;
  returnTo: string;
  role?: LoginRole;
}) {
  const router = useRouter();
  const organizer = role === "organizer";
  const codeHref = organizer && returnTo === "/organizador"
    ? "/entrar/codigo"
    : `${organizer ? "/entrar/codigo" : "/convidado/entrar/codigo"}?next=${encodeURIComponent(returnTo)}`;
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);

  const errorMessage =
    googleError === "verify_email"
      ? "Entre primeiro com um código enviado ao seu e-mail. Depois, vincule o Google nas configurações da conta."
      : googleError === "organizer_account"
      ? "Use uma conta Gmail ou Google Workspace elegível, ou entre por código com o e-mail cadastrado."
      : googleError === "unavailable"
      ? "O acesso com Google não está ativo no momento."
      : googleError === "exchange"
        ? "O Google não concluiu o acesso. Tente novamente ou use o código por e-mail."
        : googleError === "flow_configuration"
          ? "Não foi possível iniciar a sessão Google. A configuração de segurança do servidor precisa ser revisada."
        : googleError === "configuration"
          ? "O acesso com Google está indisponível. Use o código por e-mail."
          : googleError === "identity"
            ? "O Google não confirmou sua identidade. Tente novamente."
            : googleError === "cancelled"
              ? "O login com Google foi cancelado."
              : googleError === "state"
                ? "A tentativa de login expirou. Inicie novamente."
                : googleError === "server"
                  ? "Ocorreu um erro ao concluir o login. Tente novamente."
                  : googleError
                    ? "Não foi possível concluir o acesso com Google."
                    : "";

  useEffect(() => { if (errorMessage) toast.error("Acesso com Google", { description: errorMessage, id: "google-login-error" }); }, [errorMessage]);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setRequestError("");

    // Se já existe um código válido para este e-mail, reaproveita em vez de
    // gastar um novo envio.
    const existingDraft = readGuestLoginDraft(role);
    if (
      existingDraft &&
      existingDraft.expiresAt > Date.now() &&
      existingDraft.email.trim().toLowerCase() === email.trim().toLowerCase()
    ) {
      if (!organizer) toast.success("Código já enviado", {
        description: `Digite o código enviado para ${existingDraft.email}.`,
      });
      router.push(codeHref);
      return;
    }

    setSending(true);
    try {
      const requestedAt = Date.now();
      const response = await fetch(organizer ? "/api/organizador/auth/codigo" : "/api/guest/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(organizer ? { email } : { email, purpose: "login" }),
      });
      const result = (await response.json()) as {
        message?: string;
        expiresInSec?: number;
        retryAfterSec?: number;
      };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível enviar o código.");
      }

      const normalizedEmail = email.trim().toLowerCase();
      writeGuestLoginDraft({
        email: normalizedEmail,
        expiresAt:
          requestedAt + (result.expiresInSec ?? CODE_TTL_SECONDS) * 1000,
        resendAt:
          requestedAt + (result.retryAfterSec ?? RESEND_COOLDOWN_SECONDS) * 1000,
      }, role);
      if (!organizer) toast.success("Código enviado", {
        description: "Enviamos um código de 6 dígitos para o seu e-mail.",
      });
      router.push(codeHref);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Tente novamente.");
      emailInput.current?.focus();
      toast.error("Não foi possível enviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <GuestAuthShell organizer={organizer}>
      <div className="text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-app-xl bg-app-brand-soft text-app-brand-ink">
          <Mail className="size-6" />
        </span>
        <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight">
          {organizer ? "Acesso do organizador" : "Acesso do convidado"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-app-ink-muted">
          {organizer ? "Entre com seu e-mail para criar e gerenciar seus convites." : "Entre com seu e-mail para ver seus eventos e confirmações."}
        </p>
      </div>

      {errorMessage ? (
        <p role="alert" className="mt-5 rounded-app-lg border border-app-warning/30 bg-app-warning-soft px-4 py-3 text-sm text-app-warning-ink">
          {errorMessage}
        </p>
      ) : null}

      <form className="mt-6 space-y-4" onSubmit={requestCode}>
        <Field htmlFor="guest-email" label="E-mail" required>
          <Input
            ref={emailInput}
            aria-describedby={requestError ? "guest-email-error" : undefined}
            autoComplete="email"
            className="h-12"
            id="guest-email"
            onChange={(event) => { setEmail(event.target.value); setRequestError(""); }}
            placeholder="voce@exemplo.com"
            required
            type="email"
            value={email}
          />
        </Field>
        {requestError && <p id="guest-email-error" role="alert" className="text-sm text-app-danger-ink">{requestError}</p>}
        <Button
          className="h-12 w-full"
          disabled={sending}
          size="lg"
          type="submit"
        >
          {sending ? "Enviando código..." : "Continuar com e-mail"}
        </Button>
      </form>

      {googleEnabled ? (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-app-ink-muted">
            <span className="h-px flex-1 bg-app-line" />
            ou
            <span className="h-px flex-1 bg-app-line" />
          </div>
          {organizer && !googleError && <GoogleOrganizerOneTap returnTo={returnTo} autoPrompt={false} />}
          <form action="/api/guest/auth/google" method="get">
            <ControlInput name="mode" type="hidden" value={organizer ? "organizer" : "login"} />
            <ControlInput name="next" type="hidden" value={returnTo} />
            <Button
              className="h-12 w-full"
              size="lg"
              type="submit"
              variant="outline"
            >
              <svg aria-hidden="true" className="size-5" viewBox="0 0 48 48">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.5 9.5 24 9.5Z"
                />
                <path
                  fill="#4285F4"
                  d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.4-4.5 7.1l7.3 5.7c4.3-4 6.9-9.9 6.9-17.3Z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.4 28.7c-.6-1.4-.9-3-.9-4.7s.3-3.3.9-4.7l-7.8-6.1C.9 16.8 0 20.3 0 24s.9 7.2 2.6 10.8l7.8-6.1Z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.2 0 11.4-2 15.2-5.3l-7.3-5.7c-2 1.4-4.6 2.2-7.9 2.2-6.5 0-11.8-4.1-13.6-9.8l-7.8 6.1C6.5 43.6 14.6 48 24 48Z"
                />
              </svg>
              Continuar com Google
            </Button>
          </form>
        </>
      ) : null}

      <Link href={"/conta/suspensa?tipo=" + role} className="mt-5 block text-center text-sm font-medium text-app-brand-ink underline">Minha conta está suspensa · Atendimento</Link>
      <p className="mt-6 border-t border-app-line pt-4 text-center text-xs leading-5 text-app-ink-muted">
        {organizer
          ? <Link className="underline" href="/convidado/entrar">Acesso do convidado</Link>
          : <Link className="underline" href="/entrar">Acesso do organizador</Link>}
      </p>

      <Link
        className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-app-ink-muted transition hover:text-app-ink"
        href="/"
      >
        <ArrowLeft className="size-4" />
        Voltar para o início
      </Link>
    </GuestAuthShell>
  );
}
