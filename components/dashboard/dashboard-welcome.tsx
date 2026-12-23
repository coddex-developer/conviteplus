import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

const artwork = {
  organizer: { src: "/images/dashboard/calendar.svg", width: 106, height: 109 },
  guest: { src: "/images/dashboard/guest-welcome.svg", width: 168, height: 160 },
} as const;

export function DashboardWelcome({ role, name, children }: { role: keyof typeof artwork; name?: string | null; children?: ReactNode }) {
  const organizer = role === "organizer";
  return <section data-dashboard-welcome className="relative isolate grid w-full min-w-0 max-w-full items-center gap-3 overflow-hidden rounded-[1.5rem] bg-linear-to-br from-app-accent-soft to-app-brand-soft p-4 text-app-brand-ink sm:gap-6 sm:p-7 lg:p-8" style={{gridTemplateColumns:"minmax(0, 1fr) minmax(0, clamp(3.75rem, 22%, 10rem))"}}>
    <div data-welcome-copy className="relative z-10 min-w-0 space-y-2.5">
      <p className="text-xs font-semibold sm:text-sm">{organizer ? "Área do organizador" : "Área do convidado"}</p>
      <h1 className="break-words font-heading text-2xl font-bold leading-tight tracking-tight sm:text-4xl">{name?.trim() ? `Olá, ${name.trim().split(/\s+/)[0]}!` : "Olá!"} <span aria-hidden="true">👋</span></h1>
      <p className="max-w-md text-sm leading-relaxed sm:text-base">{organizer ? "Crie, gerencie e acompanhe seus eventos em um só lugar." : "Acompanhe seus convites, confirmações e ingressos."}</p>
      {children && <div className="pt-1">{children}</div>}
    </div>
    {/* The SVG has no intrinsic pixel dimensions. Constrain its grid track and
      rendered image independently at every viewport size. */}
    <div data-welcome-art className="grid min-w-0 max-w-full place-items-center">
      <Image {...artwork[role]} alt="" preload unoptimized className="block object-contain" style={{width:"100%",maxWidth:"100%",height:"auto",maxHeight:"10rem"}} />
    </div>
  </section>;
}

const tones = {
  green: "bg-app-success-soft text-app-success-ink",
  lilac: "bg-app-accent-soft text-app-accent-ink",
  beige: "bg-app-warning-soft text-app-warning-ink",
  blue: "bg-app-brand-soft text-app-brand-ink",
} as const;

export function DashboardMetric({ label, value, href, icon: Icon, tone }: { label: string; value: ReactNode; href: string; icon: LucideIcon; tone: keyof typeof tones }) {
  return <Link href={href} className={`group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-2 rounded-[1.15rem] p-3.5 transition-shadow hover:shadow-app-md focus-visible:outline-2 focus-visible:outline-app-ring focus-visible:outline-offset-2 sm:p-5 ${tones[tone]}`}>
    <span className="flex min-w-0 items-center gap-2 text-xs font-semibold sm:text-sm"><Icon aria-hidden="true" className="size-5 shrink-0 sm:size-6" /><span className="min-w-0 break-words">{label}</span></span>
    <span className="col-start-1 pl-0.5 font-heading text-2xl font-bold tabular-nums sm:text-3xl">{value}</span>
    <ChevronRight aria-hidden="true" className="col-start-2 row-start-2 size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5" />
  </Link>;
}
