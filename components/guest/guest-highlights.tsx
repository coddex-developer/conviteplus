"use client";

import { useEffect, useRef, useState } from "react";
import { useCreateInvitation } from "@/components/profile-switch";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Link2, Pause, Play } from "lucide-react";
import { ControlButton, ControlTextarea } from "@/components/ui/controls";
import { DashboardWelcome } from "@/components/dashboard/dashboard-welcome";
import { pastedInvitation } from "@/features/guest/ui/pasted-invitation";
import styles from "./invitation-promo.module.css";

function InvitationPromo() {
  const create = useCreateInvitation();
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <ControlButton ref={ref} type="button" onClick={create} className={styles.promo + " w-full text-left"} data-visible={visible}>
    <span aria-hidden="true" className={styles.art}><svg viewBox="0 0 180 180" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="coral" cx=".32" cy=".25" r=".77"><stop stopColor="var(--coral-light)"/><stop offset=".45" stopColor="var(--coral-mid)"/><stop offset="1" stopColor="var(--coral-shadow)"/></radialGradient>
        <radialGradient id="gold" cx=".32" cy=".25" r=".8"><stop stopColor="var(--gold-light)"/><stop offset=".5" stopColor="var(--gold-mid)"/><stop offset="1" stopColor="var(--gold-shadow)"/></radialGradient>
      </defs>
      <g fill="none" stroke="var(--string)" strokeWidth="1.6"><path d="M44 106Q86 135 89 167M132 103Q100 125 89 167M91 76Q77 116 89 167"/></g>
      <g transform="rotate(19 130 76)"><ellipse cx="130" cy="76" rx="31" ry="40" fill="url(#gold)"/><path fill="var(--gold-knot)" d="M130 114l-5 7h10z"/></g>
      <g transform="rotate(-19 46 79)"><ellipse cx="46" cy="79" rx="32" ry="41" fill="url(#coral)"/><path fill="var(--coral-knot)" d="M46 118l-5 7h10z"/></g>
      <ellipse cx="88" cy="49" rx="35" ry="44" fill="url(#gold)"/>
      <path d="M66 38Q70 23 81 21M24 70Q24 58 34 55" fill="none" stroke="white" strokeLinecap="round" strokeWidth="6" opacity=".68"/>
      <path fill="var(--sparkle)" d="M21 4l3 11 10 3-10 3-3 11-3-11-10-3 10-3zm122 118 3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/>
      <path fill="var(--bow)" d="M90 155q-29-20-24 0 3 8 24 3 26 8 23-6-4-11-23 3"/>
    </svg></span>
    <span className="relative block max-w-[68%] space-y-2">
      <strong className="block font-heading text-lg leading-tight sm:text-xl">Sua vez de celebrar!</strong>
      <span className="block text-sm">Crie um convite digital para a sua festa.</span>
      <span className={styles.promoAction + " inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold"}>Criar meu convite <ChevronRight aria-hidden="true" className="size-4" /></span>
    </span>
  </ControlButton>;
}


export function EmptyAgenda() {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  return <section aria-labelledby="agenda-title" className="overflow-hidden rounded-3xl border border-app-line bg-app-surface p-4 text-center shadow-sm sm:p-6">
    <div aria-hidden="true" className="relative mx-auto grid h-24 w-44 place-items-center">
      <span className="absolute inset-3 rounded-full bg-app-brand-soft blur-xl" />
      <svg viewBox="0 0 160 100" width="152" height="95" className={styles.agendaArt}>
        <defs>
          <linearGradient id="agenda-top" x2="1" y2=".5"><stop stopColor="var(--header-start)" /><stop offset="1" stopColor="var(--header-end)" /></linearGradient>
        </defs>
        <ellipse cx="80" cy="88" rx="42" ry="5" fill="var(--shadow)" opacity=".13" />
        <g transform="rotate(-7 80 52)">
          <rect x="42" y="21" width="76" height="66" rx="12" fill="var(--back)" />
          <rect x="42" y="17" width="76" height="65" rx="12" fill="var(--paper)" stroke="var(--outline)" />
          <path d="M42 39V29Q42 17 54 17H106Q118 17 118 29V39Z" fill="url(#agenda-top)" />
          <path d="M60 12V26M100 12V26" stroke="var(--ring)" strokeWidth="7" strokeLinecap="round" />
          <path d="M80 73C74 67 59 58 67 49Q73 43 80 51Q87 43 93 49C101 58 86 68 80 73" fill="var(--heart)" />
        </g>
        <path fill="var(--sparkle)" d="M26 24l3 10 9 3-9 3-3 10-3-10-9-3 9-3zm106 29 3 9 8 3-8 3-3 9-3-9-8-3 8-3z" />
        <circle cx="130" cy="27" r="4" fill="var(--dot-pink)" /><circle cx="29" cy="71" r="3" fill="var(--dot-purple)" />
      </svg>
    </div>
    <h2 id="agenda-title" className="mt-2 font-heading text-lg font-semibold">Sua agenda está livre!</h2>
    <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-app-ink-muted">Quando você confirmar presença, seus próximos eventos aparecerão aqui.</p>
    <ControlButton type="button" aria-expanded={expanded} aria-controls="agenda-link" onClick={() => setExpanded(!expanded)}
      className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-app-brand-ink hover:bg-app-brand-soft">
      <Link2 aria-hidden="true" size={17} />Recebeu um convite?
      <ChevronDown aria-hidden="true" size={16} className={expanded ? "rotate-180 motion-safe:transition-transform" : "motion-safe:transition-transform"} />
    </ControlButton>
    <div id="agenda-link" inert={!expanded} aria-hidden={!expanded} className="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300" style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}>
      <div className="min-h-0 overflow-hidden">
        <form className="mx-auto mt-2 max-w-lg space-y-3 border-t border-app-line px-1 pt-4 pb-1 text-left" onSubmit={event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("invitation") ?? "");
          const path = pastedInvitation(value, window.location.origin);
          if (!path) {
            setError("Cole um único link completo de convite do ConvitePlus. Você também pode colar a mensagem recebida.");
            return;
          }
          router.push(path);
        }}>
          <label htmlFor="agenda-address" className="block text-sm font-semibold">Link ou mensagem do convite</label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <ControlTextarea id="agenda-address" name="invitation" rows={2} maxLength={4096} autoComplete="off" spellCheck={false} autoCapitalize="none"
              placeholder="Cole aqui o que você recebeu" aria-invalid={!!error} aria-describedby={error ? "agenda-error" : undefined}
              onChange={() => setError("")} className="min-w-0 flex-1 resize-none rounded-xl border border-app-line bg-app-surface p-3 text-base focus-visible:outline-app-brand" />
            <ControlButton type="submit" className="min-h-11 rounded-xl bg-app-brand px-4 text-sm font-semibold text-app-brand-fg">Abrir convite</ControlButton>
          </div>
          {error && <p role="alert" id="agenda-error" className="text-sm text-app-danger-ink">{error}</p>}
          <ol className="list-decimal space-y-1 pl-5 text-sm leading-5 text-app-ink-muted marker:font-semibold">
            <li>Cole o link acima ou abra a mensagem original.</li>
            <li>Se precisar entrar, use o e-mail desta conta.</li>
            <li>Responda ao convite para acompanhar o evento.</li>
          </ol>
        </form>
      </div>
    </div>
  </section>;
}

export function GuestHighlights({ name }: { name?: string | null }) {
  const [promo, setPromo] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [background, setBackground] = useState(false);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const sync = () => setBackground(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  function select(value: boolean) {
    setPromo(value);
    setPaused(true);
  }
  return <section aria-label="Destaques" aria-roledescription="carrossel" className="min-w-0">
    <div className={styles.track} data-promo={promo}
      onFocusCapture={() => setPaused(true)}
      onPointerEnter={e => { if (e.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onTouchStart={e => { start.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (start.current !== null && Math.abs(e.changedTouches[0].clientX - start.current) > 45) select(!promo);
        start.current = null;
      }}>
      <div inert={promo}><DashboardWelcome role="guest" name={name} /></div>
      <div inert={!promo}><InvitationPromo /></div>
    </div>
    <div className="flex items-center justify-center text-app-brand-ink">
      {["Boas-vindas", "Criar convite"].map((label, i) => <ControlButton key={label} type="button" className="grid h-10 w-12 place-items-center" aria-label={label} aria-pressed={promo === Boolean(i)} onClick={() => select(Boolean(i))}>
        {promo === Boolean(i) ? (
          <span aria-hidden="true" className="block h-2 w-10 overflow-hidden rounded-full bg-app-brand-soft">
            <span className={styles.progress}
              style={{ animationPlayState: paused || hover || background ? "paused" : "running" }}
              onAnimationEnd={() => setPromo(value => !value)} />
          </span>
        ) : <span aria-hidden="true" className="size-2 rounded-full bg-app-ink-muted opacity-50" />}
      </ControlButton>)}
      <ControlButton type="button" className="grid size-9 place-items-center" aria-label={paused ? "Retomar carrossel" : "Pausar carrossel"} onClick={() => setPaused(!paused)}>{paused ? <Play size={15} /> : <Pause size={15} />}</ControlButton>
    </div>
  </section>;
}
