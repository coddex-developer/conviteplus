import Link from "next/link";
import { BrandLogo, BrandName } from "@/components/brand-logo";
import { Check, Sparkles } from "lucide-react";

const panelHighlights = [
  "Convidados e confirmações em tempo real",
  "Convites, modelos e avisos personalizados",
  "Notificações para acompanhar cada resposta",
];

export function AdminLoginBrandPanel() {
  return (
    <section className="relative hidden flex-col justify-between overflow-hidden bg-app-brand p-10 text-app-brand-fg md:flex lg:p-14">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
    >
      <div className="absolute -top-24 -right-20 size-72 rounded-full border border-app-brand-fg/10" />
      <div className="absolute -right-12 -bottom-32 size-96 rounded-full border border-app-brand-fg/10" />
    </div>

    <Link className="relative flex items-center gap-3" href="/">
      <span className="flex h-16 w-24 items-center justify-center"><BrandLogo width={96} height={64} alt="" className="h-16 w-auto" /></span>
      <span className="font-heading text-xl font-semibold tracking-tight">
        <BrandName/>
      </span>
    </Link>

    <div className="relative">
      <p className="inline-flex items-center gap-2 rounded-full border border-app-brand-fg/15 px-3 py-1.5 text-[11px] font-semibold tracking-[0.18em] uppercase">
        <Sparkles className="size-3.5" />
        Painel administrativo
      </p>
      <h1 className="mt-5 font-heading text-3xl leading-tight font-semibold tracking-tight text-balance lg:text-4xl">
        Cada detalhe do seu evento, em um só lugar.
      </h1>
      <p className="mt-4 max-w-sm text-sm leading-6 text-app-brand-fg/75">
        Gerencie convidados, acompanhe confirmações e mantenha tudo
        pronto para a celebração.
      </p>
      <ul className="mt-8 space-y-3 text-sm">
        {panelHighlights.map((item) => (
          <li className="flex items-start gap-3" key={item}>
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-app-brand-fg/12">
              <Check className="size-3.5" />
            </span>
            <span className="text-app-brand-fg/85">{item}</span>
          </li>
        ))}
      </ul>
    </div>

    <p className="relative text-xs text-app-brand-fg/60">
      <BrandName/> · Celebre bons momentos.
    </p>
  </section>
  );
}
