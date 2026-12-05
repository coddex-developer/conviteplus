"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";

type Role = "guest" | "organizer";
type Profile = { name: string; email: string | null; googlePicture: string | null };
const roles = ["guest", "organizer"] as const;
const destinations = { guest: "/convidado", organizer: "/organizador" };
const labels = { guest: "Área do convidado", organizer: "Área do organizador" };
const endpoints = { guest: "/api/guest/auth/session", organizer: "/api/organizador/auth" };

export function PublicAccountAccess({ loginReturnTo, onGuestLogout }: { loginReturnTo?: string; onGuestLogout?: () => void }) {
  const [profiles, setProfiles] = useState<Record<Role, Profile | null>>({ guest: null, organizer: null });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Role | null>(null);
  const [signingOut, setSigningOut] = useState<Role | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const current = ++sequence;
      const entries = await Promise.all(roles.map(async role => {
        try {
          const response = await fetch(endpoints[role], { cache: "no-store", signal: controller.signal });
          if (!response.ok) return null;
          return await response.json() as Profile;
        } catch { return null; }
      }));
      if (controller.signal.aborted || current !== sequence) return;
      setProfiles({ guest: entries[0], organizer: entries[1] });
      setLoading(false);
    }
    void load();
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, []);

  async function logout(role: Role) {
    setSigningOut(role);
    try {
      const response = await fetch(endpoints[role], { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      setProfiles(current => ({ ...current, [role]: null }));
      setOpen(null);
      if (role === "guest") onGuestLogout?.();
      toast.success("Sessão encerrada");
    } catch { toast.error("Não foi possível sair. Tente novamente."); }
    finally { setSigningOut(null); }
  }

  if (loading) return <span aria-hidden="true" className="h-10 w-24 animate-pulse rounded-full bg-app-surface-muted" />;
  const active = roles.filter(role => profiles[role]);
  const guestLogin = loginReturnTo ? "/convidado/entrar?next=" + encodeURIComponent(loginReturnTo) : "/convidado/entrar";
  if (!active.length) return <div className="flex items-center gap-1 text-xs sm:gap-2 sm:text-sm"><Link className="rounded-full px-2 py-2 font-semibold text-app-brand-ink" href="/entrar">Organizador</Link><Link className="rounded-full border border-app-line px-2 py-2 font-semibold" href={guestLogin}>Convidado</Link></div>;

  return <div className="flex min-w-0 items-center gap-1 sm:gap-2">
    {active.map(role => {
      const profile = profiles[role]!;
      return <div key={role} className="relative flex min-w-0 items-center rounded-full border border-app-line bg-app-surface">
        <Link href={destinations[role]} aria-label={labels[role]} title={labels[role]} className="flex min-h-10 min-w-0 items-center gap-1 rounded-full px-1.5 sm:gap-2 sm:px-2.5">
          {profile.googlePicture ? <span role="img" aria-label={"Foto de " + (profile.name || labels[role])} className="size-6 shrink-0 rounded-full bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(profile.googlePicture) + ")" }} /> : <UserRound aria-hidden="true" className="size-5 shrink-0 text-app-ink-muted" />}
          <span className="text-[10px] font-semibold leading-tight sm:text-xs"><span className="hidden sm:inline">Área do </span>{role === "guest" ? "Convidado" : "Organizador"}</span>
        </Link>
        <button type="button" aria-label={"Opções: " + labels[role]} aria-expanded={open === role} onClick={() => setOpen(value => value === role ? null : role)} className="flex min-h-10 items-center px-1 text-app-ink-muted"><ChevronDown className="size-3.5" /></button>
        {open === role && <div className="absolute top-full right-0 z-50 mt-2 w-56 rounded-app-xl border border-app-line bg-app-surface p-3 shadow-app-md">
          <p className="break-words text-sm font-semibold">{profile.name || labels[role]}</p>
          <p className="break-all text-xs text-app-ink-muted">{profile.email}</p>
          <Link href={destinations[role]} className="mt-2 block rounded-app-md px-2 py-2 text-sm font-semibold text-app-brand-ink" onClick={() => setOpen(null)}>{labels[role]}</Link>
          <button type="button" disabled={signingOut !== null} onClick={() => void logout(role)} className="flex min-h-10 w-full items-center gap-2 rounded-app-md px-2 text-sm hover:bg-app-surface-muted"><LogOut className="size-4" />{signingOut === role ? "Saindo..." : "Sair desta conta"}</button>
        </div>}
      </div>;
    })}
  </div>;
}
