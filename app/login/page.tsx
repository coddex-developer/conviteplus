"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      fetch("/api/auth", { cache: "no-store" })
        .then(async (response) => {
          if (response.ok) {
            router.replace("/dashboard");
            return;
          }

          const data = (await response.json()) as { message?: string };
          if (response.status !== 401) {
            throw new Error(data.message ?? "Não foi possível verificar sua sessão.");
          }
          if (active) setCheckingSession(false);
        })
        .catch((sessionError: unknown) => {
          if (!active) return;
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : "Não foi possível verificar sua sessão.",
          );
          setCheckingSession(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? "Não foi possível entrar.");
        return;
      }
      router.replace("/dashboard");
    } catch {
      setError("Não foi possível conectar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-8 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-border/70 bg-card shadow-2xl shadow-primary/5 md:grid-cols-[1fr_0.9fr]">
          <section className="relative hidden min-h-[610px] flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground md:flex lg:p-14">
            <div className="absolute -top-20 -right-16 size-80 rounded-full border border-white/15" />
            <div className="absolute -right-8 -bottom-28 size-96 rounded-full border border-white/15" />
            <Link href="/" className="relative flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-white/15 font-bold">
                C+
              </span>
              <span className="font-heading text-xl font-semibold">ConvitePlus</span>
            </Link>
            <div className="relative max-w-md">
              <p className="mb-4 text-xs font-semibold tracking-[0.2em] text-white/70 uppercase">
                Painel do organizador
              </p>
              <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight lg:text-5xl">
                Seus melhores momentos, em boas mãos.
              </h1>
              <p className="mt-5 text-base leading-7 text-white/75">
                Crie eventos, compartilhe convites e acompanhe as confirmações em um só lugar.
              </p>
            </div>
            <p className="relative text-sm text-white/60">
              Organize com carinho. Celebre sem preocupação.
            </p>
          </section>

          <section className="flex min-h-[610px] items-center justify-center p-6 sm:p-10 lg:p-14">
            <div className="w-full max-w-sm">
              <Link href="/" className="mb-10 inline-flex items-center gap-3 md:hidden">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground">
                  C+
                </span>
                <span className="font-heading text-lg font-semibold">ConvitePlus</span>
              </Link>
              <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                Acesso administrativo
              </p>
              <h2 className="font-heading text-3xl font-semibold tracking-tight">
                Boas-vindas de volta
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Entre para gerenciar seus eventos e convidados.
              </p>

              {checkingSession ? (
                <p className="mt-8 text-sm text-muted-foreground" role="status">
                  Verificando sessão...
                </p>
              ) : (
                <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="username">
                      Usuário
                    </label>
                    <input
                      autoComplete="username"
                      className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                      id="username"
                      onChange={(event) => setUsername(event.target.value)}
                      required
                      value={username}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="password">
                      Senha
                    </label>
                    <input
                      autoComplete="current-password"
                      className="h-12 w-full rounded-xl border border-input bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                      id="password"
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      type="password"
                      value={password}
                    />
                  </div>

                  {error && (
                    <p
                      aria-live="polite"
                      className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                      role="alert"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    className="flex h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={loading}
                    type="submit"
                  >
                    {loading ? "Entrando..." : "Entrar no painel"}
                  </button>
                </form>
              )}

              {!checkingSession && (
                <Link
                  className="mt-7 inline-flex text-sm font-medium text-muted-foreground transition hover:text-primary"
                  href="/"
                >
                  ← Voltar para os eventos
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
