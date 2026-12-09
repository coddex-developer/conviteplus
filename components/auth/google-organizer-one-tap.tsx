"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Credential = { credential?: string };
type GoogleId = {
  initialize(config: { client_id: string; nonce: string; callback: (data: Credential) => void; auto_select: boolean; cancel_on_tap_outside: boolean; itp_support: boolean }): void;
  prompt(): void;
  cancel(): void;
  renderButton(container: HTMLElement, options: { theme: string; size: string; text: string; shape: string; locale: string; width: number }): void;
};
const identity = () => (window as typeof window & { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;
let loading: Promise<GoogleId> | undefined;
function loadGoogle() {
  if (identity()) return Promise.resolve(identity()!);
  if (!loading) loading = new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const timer = window.setTimeout(() => { script.remove(); reject(new Error("O Google não respondeu. Use o acesso normal.")); }, 12000);
    script.onload = () => { window.clearTimeout(timer); const api = identity(); if (api) resolve(api); else { script.remove(); reject(new Error("O login rápido não pôde ser carregado.")); } };
    script.onerror = () => { window.clearTimeout(timer); script.remove(); reject(new Error("O navegador bloqueou o login rápido.")); };
    document.head.appendChild(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

export function GoogleOrganizerOneTap({ returnTo = "/organizador", autoPrompt = true }: { returnTo?: string; autoPrompt?: boolean }) {
  const button = useRef<HTMLDivElement>(null);
  const destination = useRef(returnTo);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => { destination.current = returnTo; }, [returnTo]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true, api: GoogleId | undefined, busy = false;
    function report(message: string) { if (!active) return; setMessage(message); toast.error("Acesso com Google", { description: message, id: "organizer-google-one-tap" }); }
    async function verify(data: Credential) {
      if (!active || busy) return;
      if (!data.credential) { report("O Google não retornou uma credencial. Tente novamente."); return; }
      busy = true; setPending(true); setMessage("");
      try {
        const response = await fetch("/api/guest/auth/google/one-tap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "organizer", credential: data.credential, next: destination.current }), signal: controller.signal });
        const result = await response.json().catch(() => ({})) as { authenticated?: boolean; message?: string; next?: string; requestId?: string };
        if (!response.ok || !result.authenticated || !result.next) throw new Error((result.message || "Não foi possível concluir o acesso.") + (result.requestId ? " Referência: " + result.requestId : ""));
        if (active) window.location.assign(result.next);
      } catch (error) { if (active) report(error instanceof Error ? error.message : "Não foi possível concluir o acesso."); }
      finally { busy = false; if (active) setPending(false); }
    }
    async function start() {
      try {
        const session = await fetch("/api/organizador/auth", { cache: "no-store", signal: controller.signal });
        if (session.ok || !active) return;
        if (session.status !== 401) throw new Error("Não foi possível consultar a sessão. Tente entrar novamente.");
        const response = await fetch("/api/guest/auth/google/options?mode=organizer", { cache: "no-store", signal: controller.signal });
        const options = await response.json().catch(() => ({})) as { enabled?: boolean; oneTapAvailable?: boolean; clientId?: string; nonce?: string; message?: string };
        if (!response.ok) throw new Error(options.message || "O login Google está temporariamente indisponível.");
        if (!active) return;
        if (!options.enabled) { setMessage("O acesso Google está desativado ou não configurado. Entre por e-mail."); return; }
        if (!options.oneTapAvailable || !options.clientId || !options.nonce) { setMessage("O login rápido não está configurado para este endereço. Use o acesso normal."); return; }
        api = await loadGoogle();
        if (!active) return;
        api.initialize({ client_id: options.clientId, nonce: options.nonce, callback: data => { void verify(data); }, auto_select: false, cancel_on_tap_outside: true, itp_support: true });
        if (button.current) api.renderButton(button.current, { theme: "outline", size: "large", text: "continue_with", shape: "pill", locale: "pt-BR", width: Math.max(180, Math.min(300, button.current.clientWidth)) });
        setReady(true);
        if (autoPrompt) api.prompt();
      } catch (error) { if (active) report(error instanceof Error ? error.message : "O login rápido está indisponível."); }
    }
    void start();
    return () => { active = false; controller.abort(); api?.cancel(); };
  }, [autoPrompt]);
  return <div className="space-y-2 w-full">
    <div ref={button} className="mx-auto flex min-w-0 max-w-[300px] justify-center" />
    {pending && <p role="status" className="text-sm">Validando sua conta Google…</p>}
    {message && <p role="status" className="text-xs leading-5 break-words">{message}</p>}
    {ready && !pending && <p className="text-center text-xs opacity-80">Acesso do organizador</p>}
  </div>;
}
