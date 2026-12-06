import { Clock3 } from "lucide-react";

export function ClosedInvitation({ eventName }: { eventName: string }) {
  return <section className="invitation-rsvp-panel mx-auto w-full max-w-lg" aria-labelledby="closed-invitation-title">
    <div className="invitation-rsvp-panel__state">
      <h1 id="closed-invitation-title" className="font-heading text-2xl font-semibold break-words">{eventName}</h1>
      <Clock3 aria-hidden="true" />
      <p className="invitation-rsvp-panel__eyebrow">Prazo encerrado</p>
      <p className="font-medium">As confirmações deste evento foram encerradas.</p>
    </div>
  </section>;
}
