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

export function EventJourneyCard({kind,href,unavailableReason}: {
  kind: keyof typeof journeys; href?: string; unavailableReason?: string;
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
        {href?<Link href={href} className={styles.cta}>{journey.action}<ArrowRight aria-hidden="true" size={19}/></Link>:<><span className={styles.unavailable}>Indisponível neste momento</span><p className={styles.reason}>{unavailableReason}</p></>}
      </div>
    </div>
  </article>;
}
