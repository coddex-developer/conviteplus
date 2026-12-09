"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ControlInput } from "@/components/ui/controls";
import { PageSpinner } from "@/components/ui/page-spinner";
import { supportReturnTo } from "@/lib/support-display";

function signInDestination() {
  return supportReturnTo("admin", new URLSearchParams(window.location.search).get("next"));
}

const panelHighlights = [
  "Convidados e confirmações em tempo real",
  "Convites, modelos e avisos personalizados",
  "Notificações para acompanhar cada resposta",
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [code, setCode] = useState("");
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauthUri: string; recoveryCodes: string[] } | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (new URLSearchParams(window.location.search).get("reauth") === "1") { setCheckingSession(false); return; }
      fetch("/api/auth", { cache: "no-store" })
        .then(async (response) => {
          if (response.ok) {
            router.replace(signInDestination());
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
          toast.error("Não foi possível verificar sua sessão", {
            description:
              sessionError instanceof Error
                ? sessionError.message
                : "Tente novamente.",
          });
          setCheckingSession(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [router]);

  useEffect(() => {
    if (!enrollment) return;
    let active = true;
    import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(enrollment.otpauthUri, { width: 220, margin: 2 }))
      .then(value => { if (active) setQrCode(value); }).catch(() => { /* Manual enrollment stays available. */ });
    return () => { active = false; };
  }, [enrollment]);

  function restartLogin() {
    setMfaRequired(false); setEnrollment(null); setCode(""); setPassword(""); setRecoverySaved(false); setQrCode(null);
  }

  function saveRecoveryCodes() {
    if (!enrollment) return;
    const file = new Blob(["ConvitePlus — códigos de recuperação administrativos\nGuarde em local privado. Cada código só pode ser usado uma vez, junto à sua senha.\n\n" + enrollment.recoveryCodes.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a"); link.href = url; link.download = "conviteplus-recuperacao.txt"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mfaRequired ? { action: "verify", code, recoverySaved } : { username, password }),
      });
      const data = (await response.json()) as { message?: string; authenticated?: boolean; mfaRequired?: boolean; enrollment?: { secret: string; otpauthUri: string; recoveryCodes: string[] } };
      if (!response.ok) {
        toast.error("Não foi possível entrar", {
          description:
            data.message ?? "Confira suas credenciais e tente novamente.",
        });
        return;
      }
      setPassword("");
      if (data.mfaRequired) {
        setMfaRequired(true); setEnrollment(data.enrollment ?? null); setCode(""); setRecoverySaved(false); setQrCode(null);
        return;
      }
      if (data.authenticated) router.replace(signInDestination());
    } catch (error) {
      toast.error("Não foi possível conectar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-scope min-h-screen bg-app-canvas px-4 py-4 text-app-ink sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl items-center">
        <div className="grid w-full overflow-hidden rounded-app-2xl border border-app-line bg-app-surface shadow-app-md md:grid-cols-[0.95fr_1fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-app-brand p-10 text-app-brand-fg md:flex lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <div className="absolute -top-24 -right-20 size-72 rounded-full border border-app-brand-fg/10" />
              <div className="absolute -right-12 -bottom-32 size-96 rounded-full border border-app-brand-fg/10" />
            </div>

            <Link className="relative flex items-center gap-3" href="/">
              <span className="flex size-11 items-center justify-center rounded-app-lg bg-app-brand-fg/12 font-bold"><BrandLogo width={44} height={44} icon alt="" className="size-full rounded-md p-1" /></span>
              <span className="font-heading text-xl font-semibold tracking-tight">
                ConvitePlus
              </span>
            </Link>

            <div className="relative">
              <p className="inline-flex items-center gap-2 rounded-full border border-app-brand-fg/15 px-3 py-1.5 text-[11px] font-semibold tracking-[0.18em] uppercase">
                <Sparkles className="size-3.5" />
                Painel administrativo
              </p>
              <h1 className="mt-5 font-heading text-3xl leading-tight font-semibold tracking-tight text-balance lg:text-4xl">
                Cada detalhe do seu evento, em um só lugar.
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-app-brand-fg/75">
                Gerencie convidados, acompanhe confirmações e mantenha tudo
                pronto para a celebração.
              </p>
              <ul className="mt-8 space-y-3 text-sm">
                {panelHighlights.map((item) => (
                  <li className="flex items-start gap-3" key={item}>
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-app-brand-fg/12">
                      <Check className="size-3.5" />
                    </span>
                    <span className="text-app-brand-fg/85">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="relative text-xs text-app-brand-fg/60">
              ConvitePlus · Celebre bons momentos.
            </p>
          </section>

          <section className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
            <div className="w-full max-w-sm">
              <Link
                className="mb-10 inline-flex items-center gap-2.5 md:hidden"
                href="/"
              >
                <span className="flex size-10 items-center justify-center rounded-app-md bg-app-brand text-sm font-bold text-app-brand-fg"><BrandLogo width={40} height={40} icon alt="" className="size-full rounded-md p-1" /></span>
                <span className="font-heading text-lg font-semibold tracking-tight">
                  ConvitePlus
                </span>
              </Link>

              <p className="text-[11px] font-semibold tracking-[0.2em] text-app-brand uppercase">
                Acesso administrativo
              </p>
              <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
                {enrollment ? "Proteja seu acesso" : mfaRequired ? "Confirme seu acesso" : "Boas-vindas de volta"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-app-ink-muted">
                {enrollment ? "Adicione a conta ao seu aplicativo autenticador e guarde os códigos de recuperação." : mfaRequired ? "Informe o código do seu autenticador. Se perdeu o acesso, use um código de recuperação para configurar um novo autenticador." : "Entre para administrar a plataforma ConvitePlus."}
              </p>

              {checkingSession ? (
                <PageSpinner mode="section" label="Verificando sessão administrativa" />
              ) : (
                <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                  {!mfaRequired ? <>
                  <Field htmlFor="username" label="Usuário" required>
                    <Input
                      autoComplete="username"
                      className="h-11"
                      id="username"
                      onChange={(event) => setUsername(event.target.value)}
                      required
                      value={username}
                    />
                  </Field>
                  <Field htmlFor="password" label="Senha" required>
                    <Input
                      autoComplete="current-password"
                      className="h-11"
                      id="password"
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      type="password"
                      value={password}
                    />
                  </Field>
                  </> : <>
                    {enrollment ? <div className="space-y-4 rounded-app-md border border-app-line p-4">
                      {qrCode ? <Image unoptimized alt="QR code para configurar o autenticador administrativo" className="mx-auto rounded-md" src={qrCode} width={220} height={220} /> : null}
                      <p className="text-sm text-app-ink-muted">Chave para configuração manual:</p>
                      <code className="block break-all select-all text-sm">{enrollment.secret}</code>
                      <h3 className="font-semibold">Códigos de recuperação</h3>
                      <p className="text-sm text-app-ink-muted">Cada código permite cadastrar um novo autenticador junto à sua senha. Eles são exibidos somente nesta configuração.</p>
                      <ul className="space-y-1 text-xs">
                        {enrollment.recoveryCodes.map(recovery => <li key={recovery}><code className="break-all select-all">{recovery}</code></li>)}
                      </ul>
                      <Button type="button" variant="outline" className="w-full" onClick={saveRecoveryCodes}>Salvar códigos</Button>
                      <label className="flex items-start gap-2 text-sm">
                        <ControlInput className="mt-1 size-4" type="checkbox" checked={recoverySaved} onChange={event => setRecoverySaved(event.target.checked)} required />
                        Guardei os códigos em um local privado.
                      </label>
                    </div> : null}
                    <Field htmlFor="mfa-code" label={enrollment ? "Código de 6 dígitos" : "Código do autenticador ou de recuperação"} required>
                      <Input autoComplete="one-time-code" id="mfa-code" value={code} onChange={event => setCode(event.target.value)} maxLength={35} required autoFocus />
                    </Field>
                  </>}
                  <Button
                    className="h-11 w-full"
                    disabled={loading}
                    size="lg"
                    type="submit"
                  >
                    {loading ? "Verificando..." : mfaRequired ? "Confirmar acesso" : "Continuar"}
                  </Button>
                  {mfaRequired ? <Button type="button" variant="ghost" className="w-full" onClick={restartLogin} disabled={loading}>Voltar ao início</Button> : null}
                </form>
              )}

              {!checkingSession ? (
                <Link
                  className="mt-7 inline-flex text-sm font-medium text-app-ink-muted transition hover:text-app-brand"
                  href="/"
                >
                  ← Voltar para os eventos
                </Link>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
