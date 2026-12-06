import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Baby, Cake, CalendarDays, CheckCircle2, Gift, GraduationCap, Heart, House, MessageCircle, PartyPopper, ShieldCheck, Smartphone, Users } from "lucide-react";
import { PublicSiteHeader } from "@/components/public-site-header";
import { buttonVariants } from "@/components/ui/button";

const occasions = [
  { icon: Heart, title: "Casamentos", photo: "/invite-assets/casal.jpg", tone: "bg-app-brand-soft text-app-brand-ink" },
  { icon: Cake, title: "Aniversários", photo: "/invite-assets/bolo.jpg", tone: "bg-app-warning-soft text-app-warning-ink" },
  { icon: Baby, title: "Chás de bebê", photo: "/invite-assets/ursinho.jpg", tone: "bg-app-accent-soft text-app-accent-ink" },
  { icon: Gift, title: "Chás revelação", photo: "/invite-assets/baloes.jpg", tone: "bg-app-success-soft text-app-success-ink" },
  { icon: House, title: "Casa nova", photo: "/invite-assets/mesa.jpg", tone: "bg-app-brand-soft text-app-brand-ink" },
  { icon: GraduationCap, title: "Formaturas", photo: "/invite-assets/formatura.jpg", tone: "bg-app-accent-soft text-app-accent-ink" },
  { icon: Users, title: "Confraternizações", photo: "/invite-assets/festa.jpg", tone: "bg-app-success-soft text-app-success-ink" },
  { icon: PartyPopper, title: "Outras ocasiões", photo: "/invite-assets/buque.jpg", tone: "bg-app-warning-soft text-app-warning-ink" },
];

export default function Home() {
  return <main className="min-h-screen bg-app-canvas text-app-ink">
    <PublicSiteHeader showSectionLinks />
    <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-[1fr_1fr] lg:gap-16 lg:px-8 lg:py-20">
      <div className="cp-enter max-w-xl">
        <p className="inline-flex items-center gap-2 rounded-full bg-app-brand-soft px-3 py-1.5 text-xs font-semibold text-app-brand-ink"><CalendarDays className="size-4" /> Seu evento, do convite à celebração</p>
        <h1 className="mt-5 font-heading text-5xl font-semibold leading-[1.03] tracking-tight text-balance sm:text-6xl lg:text-7xl">Menos preocupação.<span className="block text-app-brand">Mais momentos.</span></h1>
        <p className="mt-6 max-w-lg text-base leading-7 text-app-ink-muted sm:text-lg">Pare de procurar confirmações em conversas e planilhas. Crie um convite que tem a sua cara, saiba quem vai participar e organize os presentes, tudo no mesmo lugar.</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/entrar" className={buttonVariants({size:"lg",className:"min-h-12"})}>Criar meu convite gratuito <ArrowRight className="size-4" /></Link><a href="#benefits" className={buttonVariants({variant:"outline",size:"lg",className:"min-h-12"})}>Como funciona</a></div>
        <p className="mt-4 text-xs leading-6 text-app-ink-muted">Criação e prévia gratuitas. Você escolhe créditos ou assinatura quando for publicar.</p>
      </div>
      <div className="cp-enter cp-enter-delay-2 relative isolate overflow-hidden rounded-[2rem] bg-app-brand-soft p-5 sm:p-8 lg:min-h-[29rem]" aria-label="Ilustração de convite digital e organização de convidados">
        <div aria-hidden="true" className="absolute -right-20 -top-20 size-72 rounded-full border-[32px] border-app-brand/10" />
        <div aria-hidden="true" className="absolute -bottom-16 -left-12 size-48 rounded-full bg-app-accent-soft" />
        <div className="relative mx-auto grid max-w-lg grid-cols-[1fr_0.8fr] items-center gap-3 sm:gap-5">
          <div className="rounded-[1.8rem] border-[5px] border-[#263b55] bg-[#fffaf2] p-3 text-[#304b45] shadow-app-lg sm:p-5">
            <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-[#263b55]/25" />
            <div className="rounded-[1.1rem] border border-[#b9c9b6] p-3 text-center sm:p-5">
              <div className="relative mx-auto h-24 w-full overflow-hidden rounded-t-full sm:h-32"><Image src="/invite-assets/casal.jpg" alt="Imagem de casamento disponível no estúdio" fill sizes="(max-width: 640px) 160px, 240px" className="object-cover" /></div>
              <p className="mt-5 text-[10px] uppercase tracking-[0.16em]">Você é nosso convidado</p>
              <p className="mt-3 font-heading text-2xl font-semibold leading-tight sm:text-3xl">Um dia especial</p>
              <div className="mx-auto my-4 h-px w-14 bg-[#a4b9a1]" />
              <p className="text-xs leading-5">Celebre com quem importa.</p>
              <div className="mt-5 rounded-full bg-[#365c4e] px-2 py-2.5 text-xs font-semibold text-white">Confirmar presença</div>
              <p className="mt-3 text-[10px] text-[#304b45]">Presentes · Informações</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-[1.25rem] bg-white p-3 text-[#263b55] shadow-app-md sm:p-5">
              <CheckCircle2 className="mb-3 size-6 text-[#387e68]" /><p className="text-xs font-medium">Presenças</p><p className="mt-1 font-heading text-lg font-semibold">Tudo sob controle</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e1eee9]"><div className="h-full w-3/4 rounded-full bg-[#387e68]" /></div>
            </div>
            <div className="rounded-[1.25rem] bg-white p-3 text-[#263b55] shadow-app-sm sm:p-5"><Gift className="mb-3 size-6 text-[#9b7750]" /><p className="text-xs font-medium">Lista de presentes</p><p className="mt-1 text-sm font-semibold">Reservas organizadas</p></div>
            <div className="rounded-full bg-app-surface px-3 py-2 text-center text-[10px] font-semibold text-app-brand-ink">Prévia ilustrativa</div>
          </div>
        </div>
      </div>
    </section>
    <section id="benefits" className="scroll-mt-24 border-y border-app-line bg-app-surface/65 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-app-brand-ink">Organize sem complicação</p>
        <h2 className="mt-3 max-w-2xl font-heading text-3xl font-semibold tracking-tight sm:text-5xl">Tudo que você precisa, sem a bagunça.</h2>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <article className="relative overflow-hidden rounded-[2rem] bg-app-brand-soft p-7 sm:p-9"><Smartphone className="size-10 text-app-brand-ink" strokeWidth={1.5} /><h3 className="mt-6 font-heading text-2xl font-semibold text-app-brand-ink">Um convite que parece seu</h3><p className="mt-3 max-w-md leading-7 text-app-brand-ink">Escolha o modelo, personalize as cores, as fotos e os detalhes. Compartilhe um link em vez de enviar todas as informações separadamente.</p><div aria-hidden="true" className="absolute -bottom-24 -right-16 size-48 rounded-full border-[20px] border-app-brand/10" /></article>
          <div className="grid gap-4 sm:grid-cols-2"><article className="rounded-[1.5rem] bg-app-success-soft p-6"><Users className="size-7 text-app-success-ink" /><h3 className="mt-4 font-heading text-xl font-semibold">Saiba quem vem</h3><p className="mt-2 text-sm leading-6">Respostas, acompanhantes e crianças reunidos em um painel.</p></article><article className="rounded-[1.5rem] bg-app-warning-soft p-6"><Gift className="size-7 text-app-warning-ink" /><h3 className="mt-4 font-heading text-xl font-semibold">Presentes sem confusão</h3><p className="mt-2 text-sm leading-6">Monte uma lista e acompanhe as reservas dos convidados.</p></article><article className="rounded-[1.5rem] border border-app-line bg-app-surface p-6 sm:col-span-2"><MessageCircle className="size-7 text-app-brand-ink" /><h3 className="mt-3 font-heading text-xl font-semibold">Acompanhe cada atualização</h3><p className="mt-2 text-sm leading-6 text-app-ink-muted">Notificações e lembretes ajudam a manter você e os convidados informados.</p></article></div>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-app-brand-ink">Feito para sua ocasião</p><h2 className="mt-2 font-heading text-3xl font-semibold sm:text-4xl">Cada história merece um convite.</h2></div><Link href="/entrar" className="text-sm font-semibold text-app-brand-ink underline underline-offset-4">Começar a criar</Link></div>
      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">{occasions.map(({icon:Icon,title,tone,photo}) => <article key={title} className={`group overflow-hidden rounded-[1.25rem] ${tone}`}><div className="relative aspect-[5/3] overflow-hidden"><Image src={photo} alt="" fill sizes="(max-width: 640px) 50vw, (max-width: 1280px) 25vw, 280px" className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" /></div><div className="flex items-center gap-2 p-3 sm:p-4"><Icon className="size-5 shrink-0" strokeWidth={1.5} /><p className="font-heading text-sm font-semibold sm:text-base">{title}</p></div></article>)}</div>
    </section>
    <section id="about" className="scroll-mt-24 mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
      <div className="grid gap-5 rounded-[2rem] bg-app-surface p-6 border border-app-line sm:p-9 lg:grid-cols-[1fr_1fr] lg:items-center">
        <div><ShieldCheck className="size-8 text-app-brand-ink" /><h2 className="mt-4 font-heading text-3xl font-semibold">Você escolhe como publicar.</h2><p className="mt-3 max-w-lg leading-7 text-app-ink-muted">Comece criando seu convite gratuitamente. Quando estiver pronto, escolha o formato que faz sentido para você.</p><Link href="/entrar" className={buttonVariants({className:"mt-5"})}>Começar agora <ArrowRight className="size-4" /></Link></div>
        <div className="grid gap-3"><div className="rounded-[1.25rem] bg-app-brand-soft p-5"><p className="font-heading text-lg font-semibold text-app-brand-ink">Assinaturas mensais</p><p className="mt-2 text-sm leading-6">Para quem organiza eventos com frequência, conforme os limites do plano.</p></div><div className="rounded-[1.25rem] bg-app-accent-soft p-5"><p className="font-heading text-lg font-semibold text-app-accent-ink">Créditos avulsos</p><p className="mt-2 text-sm leading-6">Compra única, sem validade dos créditos. Use quando precisar publicar.</p></div></div>
      </div>
    </section>
    <footer className="border-t border-app-line bg-app-surface/70 px-4 py-8 sm:px-6 lg:px-8"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4"><Link href="/" aria-label="ConvitePlus, início"><Image alt="ConvitePlus" width={720} height={720} className="w-24" src="/images/logo.png" /></Link><p className="text-sm text-app-ink-muted">Mais perto de quem faz cada momento valer a pena.</p></div></footer>
  </main>;
}
