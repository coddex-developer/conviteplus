import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import { Dancing_Script } from "next/font/google";
import { HomeMotion } from "@/components/home/home-motion";
import Link from "next/link";
import { ArrowUpRight, Check, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import { HomeOccasions } from "@/components/home/model-experience";
import { HomePlans, HomePlanLink } from "@/components/home/home-plans";
import { publicSiteOrigin, homeTitle, homeDescription } from "@/lib/public-site-seo";

const homeScript = Dancing_Script({ subsets: ["latin"], weight: "600", variable: "--font-home-script", display: "swap" });
const origin = publicSiteOrigin();
export const metadata: Metadata = {
  title: homeTitle, description: homeDescription,
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" } } : {}),
  openGraph: { title: homeTitle, description: homeDescription, type: "website", locale: "pt_BR", siteName: "ConvitePlus", ...(origin ? { url: origin, images: [{ url: origin + "/images/logo.png", alt: "ConvitePlus" }] } : {}) },
  twitter: { card: "summary", title: homeTitle, description: homeDescription },
  robots: { index: true, follow: true },
};

const steps = [
  {number:"01",title:"Crie seu evento",text:"Dê o primeiro passo para reunir as pessoas que fazem parte da sua história.",image:"/images/home/celebrate.svg",alt:"Ilustração de um envelope de celebração"},
  {number:"02",title:"Reúna seus convidados",text:"Organize as informações do evento e acompanhe a lista de convidados em um só lugar.",image:"/images/home/guests.svg",alt:"Ilustração de uma lista de convidados"},
  {number:"03",title:"Compartilhe e surpreenda",text:"Publique seu convite, compartilhe o link e acompanhe as confirmações de presença.",image:"/images/home/share.svg",alt:"Ilustração de um convite sendo compartilhado"},
];

const questions = [
  {q:"Preciso pagar para começar?",a:"Não. Você pode criar e visualizar seu convite gratuitamente. Para publicar, escolha uma das ofertas de créditos ou assinatura disponíveis."},
  {q:"Como meus convidados recebem o convite?",a:"Após publicar, compartilhe o link do convite pelos aplicativos de mensagem ou outros canais de sua preferência."},
  {q:"Consigo acompanhar as confirmações?",a:"Sim. O painel do organizador reúne os convidados e suas confirmações de presença para facilitar a organização."},
  {q:"Posso criar pelo celular?",a:"Você pode acessar o ConvitePlus pelo navegador do celular, criar seu convite e acompanhar seu evento."},
];

export default function Home() {
  return <main className={"cp-home "+homeScript.variable}>
    <a href="#inicio" className="cp-home-skip">Pular para o conteúdo</a>
    <header className="cp-home-header">
      <div className="cp-home-nav">
        <Link href="/" className="cp-home-brand" aria-label="ConvitePlus, página inicial"><BrandLogo icon alt="" width={48} height={48} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link>
        <nav aria-label="Seções" className="cp-home-nav-links"><a href="#modelos">Ocasiões</a><a href="#como-funciona">Como funciona</a><Suspense fallback={null}><HomePlanLink/></Suspense><a href="#faq">Dúvidas</a></nav>
        <div className="cp-home-header-actions"><PublicAccountAccess/><Link href="/entrar" data-home-cta="create" className="cp-home-header-cta">Criar convite <ArrowUpRight size={14} aria-hidden="true"/></Link></div>
      </div>
    </header>

    <section id="inicio" className="cp-film cp-home-hero" data-motion="false" aria-labelledby="home-title">
      <div className="cp-home-wrap cp-hero-grid">
        <div className="cp-hero-copy">
          <p className="cp-home-kicker"><Sparkles size={16} aria-hidden="true"/> Uma nova forma de convidar</p>
          <h1 id="home-title">Sua celebração merece uma primeira impressão <em className="cp-hero-script">inesquecível.</em></h1>
          <p className="cp-home-lead">Crie convites digitais interativos, surpreenda desde o primeiro toque e organize seu evento em um só lugar.</p>
          <div className="cp-home-actions"><Link href="/entrar" data-home-cta="create" className="cp-home-primary">Criar meu convite <ArrowUpRight size={20} aria-hidden="true"/></Link><a href="#modelos" className="cp-home-secondary">Encontre sua inspiração</a></div>
          <p className="cp-hero-note"><Check size={16} aria-hidden="true"/> Crie e visualize gratuitamente. Publique quando estiver pronto.</p>
          <HomeMotion/>
        </div>
        <div className="cp-hero-art">
          <span className="cp-hero-aura" aria-hidden="true"/>
          <span className="cp-hero-glint cp-hero-glint--one" aria-hidden="true">✦</span><span className="cp-hero-glint cp-hero-glint--two" aria-hidden="true">✧</span><span className="cp-hero-glint cp-hero-glint--three" aria-hidden="true">✦</span>
          <Image src="/images/home/hero-art.svg" alt="Ilustração de um convite digital, envelope roxo, balões e detalhes dourados" width={1100} height={760} priority unoptimized className="cp-hero-photo"/>
          <div className="cp-hero-tag"><span aria-hidden="true">✦</span><div><strong>A surpresa começa aqui.</strong><small>Uma experiência em cada convite</small></div></div>
          <span className="cp-hero-caption">Composição artística ilustrativa</span>
        </div>
      </div>
      <div className="cp-home-wrap"><div className="cp-value-strip"><span><Check size={17} aria-hidden="true"/> Efeitos interativos</span><span><Check size={17} aria-hidden="true"/> Confirmação de presença</span><span><Check size={17} aria-hidden="true"/> Compartilhamento por link</span></div></div>
    </section>

    <HomeOccasions/>

    <section id="como-funciona" className="cp-home-section cp-home-steps"><div className="cp-home-wrap">
      <p className="cp-home-kicker">Da ideia à celebração</p><h2 className="cp-home-heading">Três passos. <em>Um momento único.</em></h2>
      <p className="cp-home-lead">Do primeiro convite à confirmação de presença, tudo começa aqui.</p>
      <div className="cp-step-grid">{steps.map(step=><article key={step.number} className="cp-step">
        <Image src={step.image} alt={step.alt} width={560} height={340} unoptimized className="cp-step-image"/>
        <div className="cp-step-content"><span className="cp-step-num">{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></div>
      </article>)}</div>
      <Link href="/entrar" data-home-cta="create" className="cp-home-primary">Começar a criar <ArrowUpRight size={18} aria-hidden="true"/></Link>
    </div></section>

    <Suspense fallback={null}><HomePlans/></Suspense>

    <section id="faq" className="cp-home-section cp-home-faq"><div className="cp-home-wrap cp-faq-grid">
      <div><p className="cp-home-kicker">Estamos aqui para ajudar</p><h2 className="cp-home-heading">Ficou alguma dúvida?</h2><p className="cp-home-lead">Veja como funciona antes de começar.</p></div>
      <div className="cp-faq-list">{questions.map(({q,a})=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div>
    </div></section>

    <section id="about" className="cp-home-final"><div className="cp-home-wrap">
      <div className="cp-final-card">
        <div><p className="cp-home-kicker">O próximo capítulo é seu</p><h2 className="cp-home-heading">Não envie apenas um convite. <em>Crie uma memória.</em></h2><p className="cp-home-lead">O seu momento especial começa com uma escolha.</p><Link href="/entrar" className="cp-home-primary" data-home-cta="create">Criar meu convite agora <ArrowUpRight size={19} aria-hidden="true"/></Link></div>
        <Image src="/images/home/celebrate.svg" alt="" width={560} height={340} unoptimized/>
      </div>
      <div className="cp-home-login" id="organizador"><p className="cp-home-kicker">Já tem conta?</p><Link href="/entrar" className="cp-home-secondary">Entrar como organizador</Link><Link href="/convidado/entrar" className="cp-home-secondary">Recebi um convite</Link></div>
    </div></section>
    <footer className="cp-home-footer"><div className="cp-home-wrap"><Link href="/" className="cp-home-brand"><BrandLogo icon alt="" width={48} height={48} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link><p className="cp-footer-message"><span className="cp-footer-bounce" aria-hidden="true">✦</span> Mais perto de quem faz cada momento valer a pena.</p><nav aria-label="Rodapé"><a href="#modelos">Ocasiões</a><Suspense fallback={null}><HomePlanLink/></Suspense><Link href="/entrar">Organizador</Link><Link href="/convidado/entrar">Convidado</Link><Link href="/privacidade">Privacidade</Link></nav></div></footer>
    <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}/>
  </main>;
}
