"use client";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import Link from "next/link";
import { ArrowRight, CircleCheck, Mail, Ticket } from "lucide-react";
import styles from "./event-journey-card.module.css";

const journeys = {
  invitation: {
    title: "Convite digital",
    description: "Casamentos, aniversários, chá de bebê, chá revelação e outras celebrações.",
    features: ["Confirmação de presença (RSVP)", "Acompanhantes e crianças", "Lista de presentes (opcional)"],
    action: "Criar convite",
    icon: Mail,
  },
  ticket: {
    title: "Evento com ingressos",
    description: "Festas, shows e eventos gratuitos ou pagos, com controle de entrada.",
    features: ["Ingressos gratuitos e pagos por lotes", "Cortesias e horários de liberação", "QR Code individual para entrada", "Controle de capacidade e check-in"],
    action: "Criar evento com ingressos",
    icon: Ticket,
  },
} as const;

export function EventJourneyCard({kind,href,unavailableReason,comingSoon=false,initiallyOpen=false}: {
  kind: keyof typeof journeys; href?: string; unavailableReason?: string; comingSoon?: boolean; initiallyOpen?: boolean;
}) {
  const journey=journeys[kind], Icon=journey.icon;
  return <article data-event-journey={kind} className={`${styles.card} ${styles[kind]}`}>
    <div className={styles.art} aria-hidden="true"/>
    <div className={styles.shade} aria-hidden="true"/>
    <div className={styles.content}>
      <span className={styles.icon}><Icon aria-hidden="true" size={23}/></span>
      <h2 className={styles.title}>{journey.title}</h2>
      <p className={styles.description}>{journey.description}</p>
      <ul className={styles.features}>{journey.features.map(feature=><li key={feature}><CircleCheck aria-hidden="true" size={17}/><span>{feature}</span></li>)}</ul>
      <div className={styles.footer}>
        {comingSoon ? <><span className={styles.unavailable}>Em breve</span><Dialog defaultOpen={initiallyOpen}><DialogTrigger className={styles.cta}>{journey.action}<ArrowRight aria-hidden="true" size={19}/></DialogTrigger><DialogContent className="sm:max-w-sm text-center"><span className="mx-auto flex size-14 items-center justify-center rounded-full bg-app-brand-soft text-app-brand-ink"><Ticket aria-hidden="true" size={28}/></span><DialogTitle>Ingressos em breve!</DialogTitle><DialogDescription>Estamos preparando uma experiência completa para criação e gerenciamento de ingressos. Em breve, essa funcionalidade estará disponível no ConvitePlus.</DialogDescription><DialogClose className="min-h-11 rounded-xl bg-app-brand-soft px-4 font-semibold text-app-brand-ink">Entendi</DialogClose></DialogContent></Dialog></> : href?<Link href={href} className={styles.cta}>{journey.action}<ArrowRight aria-hidden="true" size={19}/></Link>:<><span className={styles.unavailable}>Indisponível neste momento</span><p className={styles.reason}>{unavailableReason}</p></>}
      </div>
    </div>
  </article>;
}
