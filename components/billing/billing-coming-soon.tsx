export function BillingComingSoon() {
  return <section className="mx-auto grid min-h-[min(55dvh,30rem)] w-full max-w-lg place-content-center justify-items-center gap-4 px-4 py-8 text-center">
    <svg aria-hidden="true" viewBox="0 0 320 190" className="w-full max-w-[19rem]">
      <circle cx="160" cy="94" r="80" fill="var(--app-brand)" opacity=".08"/>
      <circle cx="160" cy="94" r="60" fill="var(--app-brand)" opacity=".09"/>
      <g transform="rotate(-9 160 98)">
        <rect x="98" y="58" width="128" height="90" rx="14" fill="var(--app-brand-soft)"/>
        <rect x="91" y="51" width="128" height="90" rx="14" fill="var(--app-brand)"/>
        <path d="M92 82H218" stroke="var(--app-accent-soft)" strokeWidth="15"/>
        <rect x="104" y="103" width="44" height="6" rx="3" fill="var(--app-brand-fg)" opacity=".9"/>
        <rect x="104" y="116" width="66" height="5" rx="2.5" fill="var(--app-brand-fg)" opacity=".6"/>
      </g>
      <circle cx="222" cy="126" r="30" fill="var(--app-surface-muted)" stroke="var(--app-accent)" strokeWidth="2"/>
      <path d="M222 109Q225 123 239 126Q225 129 222 143Q219 129 205 126Q219 123 222 109Z" fill="var(--app-brand-strong)"/>
      <g fill="var(--app-accent)"><path d="M76 42Q78 51 87 53Q78 55 76 64Q74 55 65 53Q74 51 76 42Z"/><path d="M246 29Q248 38 257 40Q248 42 246 51Q244 42 235 40Q244 38 246 29Z"/><path d="M70 128Q72 134 78 136Q72 138 70 144Q68 138 62 136Q68 134 70 128Z"/></g>
    </svg>
    <h1 className="font-heading text-2xl font-semibold text-app-ink sm:text-3xl">Em breve, novidades!</h1>
  </section>;
}
