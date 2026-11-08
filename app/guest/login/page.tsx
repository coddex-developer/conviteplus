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
  const [phone, setPhone] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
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
        .catch((error: unknown) => {
          toast.error("Não foi possível verificar o acesso com Google", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const googleError = searchParams.get("googleError");
  const errorMessage =
    googleError === "phone_required"
      ? "Informe seu telefone com DDD para criar sua conta Google."
      : googleError === "link_required"
        ? "Este telefone já está associado a dados existentes. Entre na conta atual e vincule o Google pelo dashboard para preservar seus eventos."
        : googleError === "unavailable"
          ? "O acesso com Google não está ativo no momento."
          : googleError === "exchange"
            ? "O Google recusou a autenticação. Confira o Client ID, o Client Secret, a PUBLIC_APP_URL e a URI de redirecionamento cadastrada no Google Cloud."
            : googleError === "configuration"
              ? "A configuração do Google está incompleta no servidor. Verifique a PUBLIC_APP_URL e as credenciais OAuth."
              : googleError === "identity"
                ? "O Google não confirmou sua identidade. Tente novamente ou confira a configuração do OAuth."
                : googleError === "cancelled"
                  ? "O login com Google foi cancelado."
                  : googleError === "state"
                    ? "A tentativa de login expirou ou não é mais válida. Inicie o acesso com Google novamente."
                    : googleError === "server"
                      ? "Ocorreu um erro ao concluir o login. Tente novamente em alguns instantes."
          : googleError
            ? "Não foi possível concluir o acesso com Google. Tente novamente."
            : "";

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
      toast.success("Acesso realizado", {
        description: "Você está conectado ao seu dashboard de convidado.",
      });
      router.replace(returnTo);
    } catch (error) {
      toast.error("Não foi possível acessar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setPhoneSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-8">
      <section className="w-full max-w-md rounded-[1.75rem] border border-border/70 bg-card p-6 shadow-xl shadow-primary/5 sm:p-9">
        <Link className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground">
            C+
          </span>
          <span className="font-heading text-lg font-semibold">ConvitePlus</span>
        </Link>
        <p className="mt-8 text-xs font-semibold tracking-[0.16em] text-primary uppercase">
          Área do convidado
        </p>
        <h1 className="mt-2 font-heading text-3xl font-semibold">
          Acesse sua conta
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {googleEnabled
            ? "Entre com a conta Google vinculada aos seus convites."
            : "Acesse ou crie sua conta informando seu telefone."}
        </p>

        {errorMessage && (
          <p
            className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm leading-5 text-amber-950"
            role="alert"
          >
            {errorMessage}
          </p>
        )}

        {googleEnabled ? (
          <form
            action="/api/guest/auth/google"
            className="mt-6 space-y-4"
            method="get"
          >
            <input name="mode" type="hidden" value="login" />
            <input name="next" type="hidden" value={returnTo} />
            <label className="block space-y-2 text-sm font-medium">
              Telefone com DDD
              <BrazilianPhoneInput
                autoComplete="tel"
                className="h-12 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                name="phone"
                onChange={setPhone}
                placeholder="Necessário apenas para criar uma conta nova"
                value={phone}
              />
              <span className="block text-xs font-normal leading-5 text-muted-foreground">
                Se você já vinculou sua conta Google, deixe este campo vazio.
                Para cadastrar uma conta nova, informe um número ainda não
                associado a eventos.
              </span>
            </label>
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
        ) : (
          <form className="mt-6 space-y-4" onSubmit={submitPhone}>
            <label className="block space-y-2 text-sm font-medium">
              Telefone com DDD
              <BrazilianPhoneInput
                autoComplete="tel"
                className="h-12 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                onChange={setPhone}
                placeholder="(11) 99999-9999"
                required
                value={phone}
              />
            </label>
            <button
              className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={phoneSubmitting}
              type="submit"
            >
              {phoneSubmitting ? "Acessando..." : "Acessar ou criar conta"}
            </button>
            <p className="text-center text-xs leading-5 text-muted-foreground">
              O acesso por telefone não verifica a titularidade do número.
              Qualquer pessoa com o número pode acessar os dados associados.
            </p>
          </form>
        )}

        {googleEnabled ? (
          <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">
            Seus eventos e confirmações são mantidos ao vincular uma conta
            Google pelo dashboard.
          </p>
        ) : null}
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
