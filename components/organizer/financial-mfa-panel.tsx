"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PageSpinner } from "@/components/ui/page-spinner";
import { FinancialMfaEnrollmentDetails, type FinancialMfaEnrollment } from "./financial-mfa-enrollment";

type Status = { enrolled: boolean; recentlyVerified: boolean; primaryFresh: boolean };
type Reply = Partial<Status> & { verified?: boolean; code?: string; message?: string; enrollment?: FinancialMfaEnrollment };
const endpoint = "/api/organizador/conta";

class ConfirmationError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}
async function post(action: string, fields: Record<string, unknown> = {}, signal?: AbortSignal): Promise<Reply> {
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...fields }), cache: "no-store", signal,
  });
  const data = await response.json().catch(() => ({})) as Reply;
  if (!response.ok) throw new ConfirmationError(data.message || "Não foi possível confirmar sua identidade. Tente novamente.", data.code);
  return data;
}

/** Enrollment material lives only in this mounted form, never in browser storage or URLs. */
export function FinancialMfaPanel({ onVerifiedAction, focusCode = false }: { onVerifiedAction?: () => void; focusCode?: boolean }) {
  const router = useRouter(), id = useId(), codeInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [enrollment, setEnrollment] = useState<FinancialMfaEnrollment | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [saved, setSaved] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [reauthenticate, setReauthenticate] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    post("mfa_status", {}, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (typeof data.enrolled !== "boolean" || typeof data.primaryFresh !== "boolean") throw new Error("Não foi possível consultar a proteção da conta.");
      setStatus({ enrolled: data.enrolled, recentlyVerified: data.recentlyVerified === true, primaryFresh: data.primaryFresh });
      setReauthenticate(!data.primaryFresh && !data.enrolled);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Tente novamente."); });
    return () => controller.abort();
  }, [loadVersion]);
  useEffect(() => {
    if (!focusCode || !status || reauthenticate || (!status.enrolled && !enrollment) || (enrollment && !saved)) return;
    const frame = requestAnimationFrame(() => codeInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [enrollment, focusCode, reauthenticate, recovery, saved, status]);

  function failed(cause: unknown) {
    if (cause instanceof ConfirmationError && cause.code === "PRIMARY_REAUTH_REQUIRED") {
      setReauthenticate(true); setEnrollment(null); setSaved(false); setCode("");
    }
    setError(cause instanceof Error ? cause.message : "Não foi possível confirmar. Tente novamente.");
  }
  async function startEnrollment(recover = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const data = await post(recover ? "mfa_recover" : "mfa_enroll", recover ? { code: code.trim() } : {});
      if (!data.enrollment?.secret || !data.enrollment.otpauthUri || data.enrollment.recoveryCodes.length !== 10) throw new Error("Não foi possível iniciar a configuração. Tente novamente.");
      setEnrollment(data.enrollment); setRecovery(false); setSaved(false); setCode("");
      setStatus({ enrolled: false, recentlyVerified: false, primaryFresh: true });
    } catch (cause) { failed(cause); }
    finally { lock.current = false; setBusy(false); }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recovery) { await startEnrollment(true); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const data = await post("mfa_verify", { code: code.trim(), ...(enrollment ? { recoverySaved: saved } : {}) });
      if (!data.verified) throw new Error("Não foi possível confirmar. Tente novamente.");
      setEnrollment(null); setSaved(false); setCode(""); setRecovery(false);
      setStatus(previous => ({ enrolled: true, recentlyVerified: true, primaryFresh: previous?.primaryFresh === true }));
      onVerifiedAction?.();
    } catch (cause) { failed(cause); }
    finally { lock.current = false; setBusy(false); }
  }
  async function signInAgain() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/api/organizador/auth", { method: "DELETE", cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão atual. Tente novamente.");
      const path = window.location.pathname;
      const next = path === "/organizador" || path.startsWith("/organizador/") ? path + window.location.search : "/organizador/conta/seguranca";
      router.replace("/entrar?next=" + encodeURIComponent(next)); router.refresh();
    } catch (cause) { failed(cause); lock.current = false; setBusy(false); }
  }

  if (!status) return <div className="space-y-3">
    {error ? <><p role="alert" className="text-sm text-app-danger-ink">{error}</p><Button type="button" variant="outline" onClick={() => { setError(""); setLoadVersion(value => value + 1); }}>Tentar novamente</Button></> : <PageSpinner mode="section" label="Verificando proteção da conta" />}
  </div>;
  return <div className="space-y-4">
    {reauthenticate ? <>
      <p className="text-sm text-app-ink-muted">Para continuar, entre novamente na sua conta. Depois do acesso, volte a confirmar a ação que escolheu.</p>
      <Button type="button" disabled={busy} onClick={() => void signInAgain()}>{busy ? "Saindo…" : "Entrar novamente"}</Button>
      {status.enrolled && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setReauthenticate(false); setRecovery(false); setError(""); }}>Usar meu aplicativo</Button>}
    </> : <>
      {!enrollment && !recovery && <p className="text-sm text-app-ink-muted">{status.enrolled ? "A verificação em duas etapas protege suas ações financeiras. Use o código do seu aplicativo para confirmar que é você." : "Ative a verificação em duas etapas para autorizar reembolsos, gerenciar pagamentos e conectar sua conta de recebimentos."}</p>}
      {!status.enrolled && !enrollment && <Button type="button" disabled={busy} onClick={() => void startEnrollment()}>{busy ? "Preparando…" : "Configurar aplicativo de autenticação"}</Button>}
      {status.recentlyVerified && !recovery && !enrollment ? <>
        <p role="status" className="text-sm font-medium text-app-success-ink">Proteção ativa. Sua identidade foi confirmada.</p>
        {onVerifiedAction && <Button type="button" onClick={onVerifiedAction}>Continuar</Button>}
      </> : (status.enrolled || enrollment) && <form onSubmit={verify} className="space-y-4">
        {enrollment && <FinancialMfaEnrollmentDetails enrollment={enrollment} saved={saved} onSavedAction={setSaved} disabled={busy} />}
        {recovery && <p className="text-sm text-app-ink-muted">Use um código de recuperação salvo anteriormente. Em seguida, você vai configurar outro aplicativo e receber novos códigos.</p>}
        <Field htmlFor={id} label={recovery ? "Código de recuperação" : "Código de 6 dígitos"} required>
          <Input ref={codeInput} id={id} value={code} onChange={event => setCode(event.target.value)} autoComplete="one-time-code" inputMode={recovery ? "text" : "numeric"} pattern={recovery ? undefined : "[0-9]{6}"} maxLength={recovery ? 35 : 6} required disabled={busy} aria-invalid={error ? true : undefined} aria-describedby={error ? id + "-error" : undefined} />
        </Field>
        <Button type="submit" disabled={busy || (recovery ? !code.trim() : !/^\d{6}$/.test(code.trim())) || Boolean(enrollment && !saved)}>{busy ? "Verificando…" : recovery ? "Configurar novo aplicativo" : onVerifiedAction ? "Confirmar e continuar" : "Confirmar proteção"}</Button>
        {enrollment && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setEnrollment(null); setSaved(false); setCode(""); setStatus(null); setError(""); setLoadVersion(value => value + 1); }}>Recomeçar configuração</Button>}
      </form>}
      {status.enrolled && !enrollment && <Button type="button" variant="ghost" disabled={busy} onClick={() => { if (!recovery && !status.primaryFresh) { setReauthenticate(true); return; } setRecovery(value => !value); setCode(""); setError(""); }}>{recovery ? "Usar meu aplicativo" : "Não tenho acesso ao aplicativo"}</Button>}
    </>}
    {error && <p id={id + "-error"} role="alert" className="text-sm text-app-danger-ink">{error}</p>}
  </div>;
}

export function OrganizerFinancialSecurity() {
  return <section data-financial-security className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
    <h2 className="font-heading text-lg font-semibold">Verificação em duas etapas</h2>
    <FinancialMfaPanel />
  </section>;
}
