"use client";

import Link from "next/link";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";

function GuestLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const returnTo =
    nextPath?.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/guest/dashboard";

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [showLegacyPhone, setShowLegacyPhone] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneSubmitting, setPhoneSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch("/api/guest/auth/google/options", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) {
            const result = (await response.json()) as { message?: string };
            throw new Error(result.message ?? "Não foi possível consultar o Google.");
          }
          return (await response.json()) as { enabled: boolean };
        })
        .then((result) => setGoogleEnabled(result.enabled))
        .catch(() => {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const googleError = searchParams.get("googleError");
  const errorMessage =
    googleError === "unavailable"
      ? "O acesso com Google não está ativo no momento."
      : googleError === "exchange"
        ? "O Google recusou a autenticação. Confira a configuração OAuth."
        : googleError === "configuration"
          ? "A configuração do Google está incompleta no servidor."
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

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch("/api/guest/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "login" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível enviar o código.");
      }
      setStep("code");
      toast.success("Código enviado", {
        description: "Enviamos um código de 6 dígitos para o seu e-mail.",
      });
    } catch (error) {
      toast.error("Não foi possível enviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSending(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerifying(true);
    try {
      const response = await fetch("/api/guest/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, purpose: "login" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Código inválido.");
      }
      router.replace(returnTo);
      router.refresh();
    } catch (error) {
      toast.error("Não foi possível entrar", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setVerifying(false);
    }
  }

  async function submitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPhoneSubmitting(true);
    try {
      const response = await fetch("/api/guest/auth/phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível acessar a conta.");
      }
      router.replace("/guest/dashboard");
      router.refresh();
    } catch (error) {
      toast.error("Não foi possível acessar", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setPhoneSubmitting(false);
    }
  }

  const inputClass =
    "h-12 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-border/70 bg-card p-6 shadow-sm sm:p-8">
        <div className="text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground shadow-md shadow-primary/20">
            C+
          </span>
          <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight">
            Acesse sua conta
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Entre com seu e-mail para ver seus eventos e confirmações.
          </p>
        </div>

        {errorMessage && (
          <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-900">
            {errorMessage}
          </p>
        )}

        {step === "email" ? (
          <form className="mt-6 space-y-4" onSubmit={requestCode}>
            <label className="block space-y-2 text-sm font-medium">
              E-mail
              <input
                autoComplete="email"
                className={inputClass}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
                required
                type="email"
                value={email}
              />
            </label>
            <button
              className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={sending}
              type="submit"
            >
              {sending ? "Enviando código..." : "Receber código de acesso"}
            </button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={verifyCode}>
            <p className="text-sm text-muted-foreground">
              Enviamos um código de 6 dígitos para{" "}
              <span className="font-semibold text-foreground">{email}</span>.
            </p>
            <label className="block space-y-2 text-sm font-medium">
              Código de acesso
              <input
                autoComplete="one-time-code"
                className={`${inputClass} text-center text-xl tracking-[0.5em]`}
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
              className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={verifying || code.length !== 6}
              type="submit"
            >
              {verifying ? "Verificando..." : "Entrar"}
            </button>
            <button
              className="w-full text-sm font-medium text-muted-foreground transition hover:text-primary"
              onClick={() => setStep("email")}
              type="button"
            >
              Usar outro e-mail
            </button>
          </form>
        )}

        {googleEnabled && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              ou
              <span className="h-px flex-1 bg-border" />
            </div>
            <form action="/api/guest/auth/google" method="get">
              <input name="mode" type="hidden" value="login" />
              <input name="next" type="hidden" value={returnTo} />
              <button
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-5 text-sm font-semibold shadow-sm transition hover:bg-muted"
                type="submit"
              >
                <svg aria-hidden="true" className="size-5" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.5 9.5 24 9.5Z" />
                  <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.4-4.5 7.1l7.3 5.7c4.3-4 6.9-9.9 6.9-17.3Z" />
                  <path fill="#FBBC05" d="M10.4 28.7c-.6-1.4-.9-3-.9-4.7s.3-3.3.9-4.7l-7.8-6.1C.9 16.8 0 20.3 0 24s.9 7.2 2.6 10.8l7.8-6.1Z" />
                  <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.3l-7.3-5.7c-2 1.4-4.6 2.2-7.9 2.2-6.5 0-11.8-4.1-13.6-9.8l-7.8 6.1C6.5 43.6 14.6 48 24 48Z" />
                </svg>
                Continuar com Google
              </button>
            </form>
          </>
        )}

        {!showLegacyPhone ? (
          <button
            className="mt-6 w-full text-center text-xs font-medium text-muted-foreground transition hover:text-primary"
            onClick={() => setShowLegacyPhone(true)}
            type="button"
          >
            Ainda uso o acesso por telefone
          </button>
        ) : (
          <form className="mt-6 space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-4" onSubmit={submitPhone}>
            <p className="text-xs leading-5 text-muted-foreground">
              O acesso por telefone foi descontinuado. Você poderá usá-lo apenas
              para iniciar a migração da sua conta para o e-mail.
            </p>
            <label className="block space-y-2 text-sm font-medium">
              Telefone com DDD
              <BrazilianPhoneInput
                autoComplete="tel"
                className={inputClass}
                onChange={setPhone}
                placeholder="(11) 99999-9999"
                required
                value={phone}
              />
            </label>
            <button
              className="flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
              disabled={phoneSubmitting}
              type="submit"
            >
              {phoneSubmitting ? "Verificando..." : "Continuar com telefone"}
            </button>
          </form>
        )}

        <Link
          className="mt-7 inline-flex text-sm font-medium text-muted-foreground transition hover:text-primary"
          href="/"
        >
          ← Voltar para os eventos
        </Link>
      </section>
    </main>
  );
}

export default function GuestLoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </main>
      }
    >
      <GuestLoginForm />
    </Suspense>
  );
}

