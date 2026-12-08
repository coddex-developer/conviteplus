"use client";

import { ControlButton } from "@/components/ui/controls";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, CalendarDays, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";

type Role = "guest" | "organizer";
type Profile = { name: string; email: string | null; googlePicture: string | null };
const roles = ["guest", "organizer"] as const;
const destinations = { guest: "/convidado", organizer: "/organizador" };
const endpoints = { guest: "/api/guest/auth/session", organizer: "/api/organizador/auth" };

export function PublicAccountAccess({ loginReturnTo, onGuestLogout }: { loginReturnTo?: string; onGuestLogout?: () => void }) {
  const [profiles, setProfiles] = useState<Record<Role, Profile | null>>({ guest: null, organizer: null });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) { if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false); }
    function escape(event: KeyboardEvent) { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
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
    window.addEventListener("profile-picture-changed", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); window.removeEventListener("profile-picture-changed", load); };
  }, []);

  async function logout(role: Role) {
    setSigningOut(role);
    try {
      const response = await fetch(endpoints[role], { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      setProfiles(current => ({ ...current, [role]: null }));
      setOpen(false);
      if (role === "guest") onGuestLogout?.();
      toast.success("Sessão encerrada");
    } catch { toast.error("Não foi possível sair. Tente novamente."); }
    finally { setSigningOut(null); }
  }

  if (loading) return <span aria-hidden="true" className="h-10 w-24 animate-pulse rounded-full bg-app-surface-muted" />;
  const active = roles.filter(role => profiles[role]);
  const guestLogin = loginReturnTo ? "/convidado/entrar?next=" + encodeURIComponent(loginReturnTo) : "/convidado/entrar";
  if (!active.length) return <div className="flex items-center gap-1 text-xs sm:gap-2 sm:text-sm"><Link className="rounded-full px-2 py-2 font-semibold text-app-brand-ink" href="/entrar">Organizador</Link><Link className="rounded-full border border-app-line px-2 py-2 font-semibold" href={guestLogin}>Convidado</Link></div>;

  const available = (["organizer", "guest"] as const).filter(role => profiles[role]);
  const profile = available.map(role => profiles[role]!).find(item => item.googlePicture) ?? profiles[available[0]]!;
  return <div ref={menuRef} className="relative shrink-0">
    <ControlButton ref={triggerRef} type="button" aria-label="Opções da conta" aria-expanded={open} aria-controls="public-account-options" onClick={() => setOpen(value => !value)} className="flex min-h-11 items-center gap-2 rounded-full border border-app-line bg-app-surface px-2.5 transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      {profile.googlePicture ? <span role="img" aria-label={"Foto de " + (profile.name || "perfil")} className="size-8 shrink-0 rounded-full bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(profile.googlePicture) + ")" }} /> : <span className="grid size-8 place-items-center rounded-full bg-app-surface-muted"><UserRound aria-hidden="true" className="size-5 text-app-ink-muted" /></span>}
      <ChevronDown aria-hidden="true" className={"size-4 text-app-ink-muted transition-transform " + (open ? "rotate-180" : "")} />
    </ControlButton>
    {open && <div id="public-account-options" className="absolute top-full right-0 z-50 mt-2 w-[min(17rem,calc(100vw-2rem))] rounded-app-xl border border-app-line bg-app-surface p-2 shadow-app-md">
      <nav aria-label="Dashboards disponíveis" className="grid gap-1">
        {available.map(role => {
          const Icon = role === "organizer" ? LayoutDashboard : CalendarDays;
          return <Link key={role} href={destinations[role]} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-app-md px-3 py-2 text-sm font-semibold text-app-ink hover:bg-app-surface-muted">
            <Icon aria-hidden="true" className="size-5 shrink-0 text-app-brand-ink" />
            <span className="min-w-0">{available.length === 1 ? "Acessar " : ""}Dashboard {role === "organizer" ? "Organizador" : "Convidado"}{available.length > 1 && profiles.organizer?.email !== profiles.guest?.email && <small className="block break-all font-normal text-app-ink-muted">{profiles[role]?.email}</small>}</span>
          </Link>;
        })}
      </nav>
      <div className="mt-2 grid gap-1 border-t border-app-line pt-2">
        {available.map(role => <ControlButton key={role} type="button" disabled={signingOut !== null} onClick={() => void logout(role)} className="flex min-h-10 w-full items-center gap-3 rounded-app-md px-3 text-left text-xs text-app-ink-muted hover:bg-app-surface-muted"><LogOut aria-hidden="true" className="size-4 shrink-0" />{signingOut === role ? "Saindo..." : available.length === 1 ? "Sair da conta" : "Sair como " + (role === "organizer" ? "organizador" : "convidado")}</ControlButton>)}
      </div>
    </div>}
  </div>;
}
