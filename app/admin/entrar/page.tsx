"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardPaste, Clock3, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ControlInput } from "@/components/ui/controls";
import { PageSpinner } from "@/components/ui/page-spinner";
import { supportReturnTo } from "@/lib/support-display";

function signInDestination() {
  return supportReturnTo("admin", new URLSearchParams(window.location.search).get("next"));
}

const MFA_WINDOW_MS = 5 * 60 * 1000;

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
  const codeInput = useRef<HTMLInputElement>(null);
  const [codeFeedback, setCodeFeedback] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauthUri: string; recoveryCodes: string[] } | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const expired = mfaRequired && secondsLeft === 0;
  const validCode = recoveryMode
    ? /^[a-fA-F0-9]{32}$/.test(code.replace(/-/g, ""))
    : /^[0-9]{6}$/.test(code);
  const canVerify = !expired && validCode && (!enrollment || recoverySaved);
  const countdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  useEffect(() => {
    if (expiresAt === null) return;
    const timer = window.setInterval(() => setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))), 250);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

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
    setMfaRequired(false); setEnrollment(null); setCode(""); setCodeFeedback(""); setPassword(""); setRecoverySaved(false); setQrCode(null); setRecoveryMode(false); setExpiresAt(null); setSecondsLeft(0);
  }

  function switchVerificationMode() {
    setCode("");
    setCodeFeedback("");
    setRecoveryMode(current => !current);
  }

  function applyPastedCode(value: string) {
    const digits = value.replace(/[\s\u200b\u200e\u200f-]/g, "");
    if (!/^[0-9]{6}$/.test(digits)) {
      setCodeFeedback("Copie apenas os seis números do autenticador.");
      return;
    }
    setCode(digits);
    setCodeFeedback("Código colado. Confirme o acesso.");
  }

  async function pasteCode() {
    const input = codeInput.current;
    if (!input || input.disabled) return;
    try {
      if (!navigator.clipboard?.readText) throw new Error("clipboard unavailable");
      const value = await navigator.clipboard.readText();
      if (codeInput.current !== input || input.disabled) return;
      applyPastedCode(value);
    } catch {
      if (codeInput.current === input && !input.disabled) {
        setCodeFeedback("Toque e segure o campo para colar, ou use Ctrl+V / Cmd+V.");
      }
    } finally {
      if (codeInput.current === input && !input.disabled) input.focus();
    }
  }

  async function copySetupKey() {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      toast.success("Chave copiada. Cole no seu autenticador.");
    } catch {
      toast.error("Selecione e copie a chave manualmente.");
    }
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
    if (loading || (mfaRequired && (!canVerify || (expiresAt !== null && Date.now() >= expiresAt)))) return;
    const startedAt = Date.now();
    setLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mfaRequired ? { action: "verify", code, recoverySaved } : { username, password }),
      });
      const data = (await response.json()) as { message?: string; authenticated?: boolean; mfaRequired?: boolean; enrollment?: { secret: string; otpauthUri: string; recoveryCodes: string[] } };
      if (!response.ok) {
        if (mfaRequired && response.status === 401) {
          setCode("");
          setCodeFeedback("Código não aceito. Use o código atual do autenticador.");
          codeInput.current?.focus();
        }
        toast.error("Não foi possível entrar", {
          description:
            data.message ?? "Confira suas credenciais e tente novamente.",
        });
        return;
      }
      setPassword("");
      if (data.mfaRequired) {
        const deadline = startedAt + MFA_WINDOW_MS;
        setExpiresAt(deadline); setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
        setMfaRequired(true); setEnrollment(data.enrollment ?? null); setCode(""); setCodeFeedback(""); setRecoverySaved(false); setQrCode(null); setRecoveryMode(false);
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

              {mfaRequired ? (
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid size-14 shrink-0 place-items-center rounded-app-xl bg-app-brand-soft text-app-brand-ink">
                    <ShieldCheck className="size-7" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-app-brand">Etapa 2 de 2</p>
                    <p className="text-sm font-medium text-app-ink-muted">Verificação em duas etapas</p>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] font-semibold tracking-[0.2em] text-app-brand uppercase">Acesso administrativo</p>
              )}
              <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
                {enrollment ? "Proteja seu acesso" : mfaRequired ? "Verifique sua identidade" : "Boas-vindas de volta"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-app-ink-muted">
                {enrollment ? "Configure a conta ConvitePlus em um aplicativo autenticador. O código não é enviado por e-mail nem por SMS." : mfaRequired ? (recoveryMode ? "Informe um dos códigos de recuperação guardados para configurar um novo autenticador." : "Abra seu autenticador e informe o código de seis dígitos da conta ConvitePlus.") : "Entre para administrar a plataforma ConvitePlus."}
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
                    <div className="flex items-center justify-between gap-3 rounded-app-lg border border-app-line bg-app-canvas px-3 py-3">
                      <div className="flex min-w-0 items-center gap-2 text-xs text-app-ink-muted">
                        <Clock3 className="size-4 shrink-0" aria-hidden="true" />
                        <span>Tempo para confirmar</span>
                      </div>
                      <span className={`shrink-0 rounded-full border border-app-line bg-app-surface px-3 py-1 font-mono text-sm font-semibold tabular-nums ${secondsLeft <= 60 ? "text-app-danger-ink" : "text-app-ink"}`}>{countdown}</span>
                    </div>
                    {expired ? (
                      <div role="alert" className="space-y-2 rounded-app-md border border-app-danger p-4 text-sm">
                        <p className="font-semibold text-app-danger-ink">Esta verificação expirou.</p>
                        <p className="text-app-ink-muted">Volte ao início e entre novamente. Se estiver cadastrando um autenticador, utilize apenas a nova chave e os novos códigos de recuperação.</p>
                      </div>
                    ) : <>
                    {enrollment ? <div className="min-w-0 space-y-4 rounded-app-md border border-app-line p-4">
                      <h3 className="font-semibold">1. Adicione a conta ConvitePlus</h3>
                      <p className="text-sm leading-6 text-app-ink-muted">Abra o Google Authenticator, Microsoft Authenticator ou Senhas do iPhone. Escaneie o QR Code ou, no mesmo celular, copie a chave para cadastrar um código baseado em tempo (TOTP).</p>
                      {qrCode ? <Image unoptimized alt="QR code para configurar o autenticador administrativo" className="mx-auto h-auto max-w-full rounded-md" src={qrCode} width={220} height={220} /> : null}
                      <p className="text-sm text-app-ink-muted">Chave para configuração manual:</p>
                      <code className="block break-all select-all text-sm">{enrollment.secret}</code>
                      <Button type="button" variant="outline" className="w-full" onClick={copySetupKey}>Copiar chave de configuração</Button>
                      <h3 className="font-semibold">2. Guarde os códigos de recuperação</h3>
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
                    {recoveryMode ? (
                      <Field htmlFor="mfa-recovery" label="Código de recuperação" required>
                        <Input
                          id="mfa-recovery"
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={code}
                          onChange={event => setCode(event.target.value.replace(/[^a-fA-F0-9]/g, "").slice(0, 32).match(/.{1,8}/g)?.join("-") ?? "")}
                          pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{8}){3}"
                          maxLength={35}
                          placeholder="xxxxxxxx-xxxxxxxx-xxxxxxxx-xxxxxxxx"
                          disabled={loading}
                          required
                          autoFocus
                        />
                        <p className="text-xs leading-5 text-app-ink-muted">Cole um código completo de recuperação. Você precisará configurar um novo autenticador.</p>
                      </Field>
                    ) : (
                      <div className="space-y-3 rounded-app-xl border border-app-line bg-app-canvas p-3 sm:p-4">
                        <Field htmlFor="mfa-code" label={enrollment ? "3. Código de 6 dígitos" : "Código de 6 dígitos"} required>
                          <ControlInput
                            ref={codeInput}
                            id="mfa-code"
                            className="h-16 w-full min-w-0 rounded-app-lg border border-app-line-strong bg-app-surface px-3 text-center font-mono text-2xl font-semibold tracking-[0.35em] text-app-ink tabular-nums shadow-app-xs outline-none transition placeholder:text-app-ink-muted/50 focus:border-app-brand focus:ring-4 focus:ring-app-brand/10 disabled:opacity-60 sm:text-3xl"
                            aria-describedby="mfa-code-hint mfa-code-feedback"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder="······"
                            value={code}
                            onChange={event => { setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6)); setCodeFeedback(""); }}
                            onPaste={event => {
                              event.preventDefault();
                              applyPastedCode(event.clipboardData.getData("text/plain") || event.clipboardData.getData("text"));
                            }}
                            pattern="[0-9]{6}"
                            disabled={loading}
                            required
                            autoFocus={!enrollment}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p id="mfa-code-hint" className="text-xs leading-5 text-app-ink-muted">O código muda a cada 30 segundos.</p>
                            <span className="text-xs tabular-nums text-app-ink-muted">{code.length}/6</span>
                          </div>
                        </Field>
                        <Button type="button" variant="outline" className="w-full" onClick={() => void pasteCode()} disabled={loading}>
                          <ClipboardPaste className="size-4" aria-hidden="true" /> Colar código
                        </Button>
                        <p id="mfa-code-feedback" role="status" className={codeFeedback ? "text-xs leading-5 text-app-ink-muted" : "sr-only"}>{codeFeedback}</p>
                      </div>
                    )}
                    </>}
                  </>}
                  <Button
                    className="h-11 w-full"
                    disabled={loading || (mfaRequired && !canVerify)}
                    size="lg"
                    type="submit"
                  >
                    {loading ? "Verificando..." : mfaRequired ? "Confirmar acesso" : "Continuar"}
                  </Button>
                  {mfaRequired ? (
                    <div className="flex flex-col items-center gap-1 border-t border-app-line pt-3">
                      {!expired && !enrollment ? (
                        <Button type="button" variant="ghost" className="w-full" disabled={loading} onClick={switchVerificationMode}>
                          {recoveryMode ? "Usar código do autenticador" : "Usar código de recuperação"}
                        </Button>
                      ) : null}
                      <Button type="button" variant="ghost" className="w-full" onClick={restartLogin} disabled={loading}>{expired ? "Iniciar nova verificação" : "Voltar ao início"}</Button>
                    </div>
                  ) : null}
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
