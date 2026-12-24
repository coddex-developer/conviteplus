"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Check, UserRound } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Role = "guest" | "organizer";
type Action = Role | "create";
type Identity = { role: Role; linked: boolean; subjectId: string };
const destinations = {
  guest: "/convidado",
  organizer: "/organizador",
  create: "/organizador/eventos/novo?modalidade=convite",
};

const ProfileContext = createContext<{
  role: Role;
  linked: boolean;
  action: Action | null;
  error: string;
  start: (action: Action) => void;
  dismiss: () => void;
} | null>(null);

export function ProfileProvider({ children, role, linked, subjectId }: Identity & { children: ReactNode }) {
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    // A restored page may contain a session that was replaced in the other panel.
    function restore(event: PageTransitionEvent) {
      if (event.persisted && pending.current) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function start(next: Action) {
    if (pending.current) return;
    pending.current = true;
    setError("");
    setAction(next);
    try {
      const response = await fetch("/api/profile/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: role, subjectId, action: next }),
      });
      const data: unknown = await response.json();
      if (response.ok && data && typeof data === "object" && "destination" in data && data.destination === destinations[next]) {
        // Start a fresh document so the new session never reuses a prefetched account.
        window.location.replace(destinations[next]);
        return;
      }
      if (data && typeof data === "object" && "message" in data && typeof data.message === "string" && data.message.trim()) {
        setError(data.message);
      } else {
        setError("Não foi possível acessar o perfil agora.");
      }
    } catch {
      setError("Não conseguimos concluir a troca. Confira sua conexão e tente novamente.");
    }
    pending.current = false;
  }

  function dismiss() {
    if (pending.current) return;
    setError("");
    setAction(null);
  }

  return <ProfileContext.Provider value={{ role, linked, action, error, start, dismiss }}>{children}</ProfileContext.Provider>;
}

export function useCreateInvitation() {
  const profile = useContext(ProfileContext);
  if (!profile || profile.role !== "guest") throw new Error("A criação requer o painel do convidado.");
  return () => profile.start("create");
}

export function ProfileOptions({ close }: { close: () => void }) {
  const profile = useContext(ProfileContext);
  if (!profile?.linked) return null;
  return <section aria-label="Alternar perfil" className="space-y-1">
    <p className="px-3 text-xs font-semibold text-app-ink-muted">Alternar perfil</p>
    {(["guest", "organizer"] as const).map(role => {
      const current = profile.role === role;
      const Icon = role === "guest" ? UserRound : CalendarDays;
      return <ControlButton key={role} type="button" disabled={current} aria-current={current}
        onClick={() => { close(); profile.start(role); }}
        className={`flex w-full items-center gap-3 rounded-app-lg px-3 py-2 text-sm font-medium ${current ? "bg-app-brand-soft text-app-brand-ink" : "hover:bg-app-surface-muted"}`}>
        <Icon aria-hidden="true" className="size-5" />
        {role === "guest" ? "Convidado" : "Organizador"}
        {current && <Check aria-hidden="true" className="ml-auto size-4" />}
      </ControlButton>;
    })}
  </section>;
}

export function ProfileTransition({ avatar }: { avatar: ReactNode }) {
  const profile = useContext(ProfileContext);
  if (!profile?.action) return null;
  const { action, linked, start, error, dismiss } = profile;
  const message = action === "create" && !linked ? "Preparando seu espaço de organizador…"
    : action === "guest" ? "Acessando seu painel de convidado…" : "Acessando seu painel de organizador…";
  return <Dialog open onOpenChange={open => { if (!open) dismiss(); }}>
    <DialogContent showCloseButton={false} className="justify-items-center py-8 text-center motion-reduce:animate-none sm:max-w-sm">
      <div className="relative grid place-items-center p-2">
        {avatar}
        {!error && <span aria-hidden="true" className="absolute inset-0 rounded-full border-[3px] border-app-brand-soft border-t-app-brand motion-safe:animate-spin" />}
      </div>
      <DialogTitle aria-live="polite">{error ? "Não foi possível trocar de perfil" : message}</DialogTitle>
      {error && <>
        <DialogDescription role="alert">{error}</DialogDescription>
        <div className="flex flex-wrap justify-center gap-2">
          <ControlButton type="button" onClick={dismiss} className="rounded-app-lg border border-app-line px-4">Voltar</ControlButton>
          <ControlButton type="button" onClick={() => start(action)} className="rounded-app-lg bg-app-brand px-4 font-semibold text-app-brand-fg">Tentar novamente</ControlButton>
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}
