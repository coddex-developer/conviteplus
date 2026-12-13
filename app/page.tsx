import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Check, MessageCircle, Users, Gift, ChevronDown } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import { HomeMotion } from "@/components/home/home-motion";
import { HomePlans, HomePlanLink } from "@/components/home/home-plans";
import { publicSiteOrigin, homeTitle, homeDescription } from "@/lib/public-site-seo";
import "./styles/home-sales.css";

const origin = publicSiteOrigin();
export const metadata: Metadata = {
  title: homeTitle, description: homeDescription,
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" } } : {}),
  openGraph: { title: homeTitle, description: homeDescription, type: "website", locale: "pt_BR", siteName: "ConvitePlus", ...(origin ? { url: origin, images: [{ url: origin + "/images/logo.png", alt: "ConvitePlus" }] } : {}) },
  twitter: { card: "summary", title: homeTitle, description: homeDescription },
  robots: { index: true, follow: true },
};


const examples = [
  { title: "Casamentos", image: "/invite-assets/colecao/jardim-botanico.svg" },
  { title: "Aniversários", image: "/invite-assets/colecao/envelope-surpresa.svg" },
  { title: "Chá de bebê", image: "/invite-assets/colecao/colo-de-nuvem.svg" },
  { title: "Festas infantis", image: "/invite-assets/infantil/jardim-das-fadas.svg" },
  { title: "Chá revelação", image: "/invite-assets/colecao/dois-palpites.svg" },
  { title: "Festas temáticas", image: "/invite-assets/infantil/unicornio-magico.svg" },
];
const steps = [
  { title: "Crie seu convite", text: "Escolha um estilo e personalize com os detalhes do evento.", image: "/images/home/personalize.svg" },
  { title: "Compartilhe o link", text: "Publique e envie pelo WhatsApp ou onde preferir.", image: "/images/home/share.svg" },
  { title: "Acompanhe as respostas", text: "Veja as confirmações de presença no seu painel.", image: "/images/home/guests.svg" },
];
const questions = [
  { q: "Preciso pagar para começar?", a: "Não. Você pode criar e visualizar seu convite gratuitamente. Para publicar, escolha uma oferta de créditos ou assinatura disponível." },
  { q: "Meu convidado precisa instalar um aplicativo?", a: "Não. O convite é acessado pelo link, no navegador." },
  { q: "Posso criar pelo celular?", a: "Sim. Você pode criar seu convite e acompanhar seu evento pelo navegador do celular." },
  { q: "Como acompanho as confirmações?", a: "As respostas dos convidados ficam disponíveis no painel do organizador." },
];
function CreateLink({ children = "Criar meu convite" }: { children?: string }) {
  return <Link href="/entrar" data-home-cta="create" className="cp-home-primary">{children}<ArrowUpRight size={19} aria-hidden="true"/></Link>;
}
function Brand() {
  return <Link href="/" className="cp-home-brand" aria-label="ConvitePlus, início"><BrandLogo icon alt="" width={40} height={40} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link>;
}
function Gallery({ duplicate = false }: { duplicate?: boolean }) {
  return <div className="cps-gallery-track" aria-hidden={duplicate || undefined}>{examples.map(item => <figure key={item.title} className="cps-gallery-item"><div className="cps-gallery-art"><Image src={item.image} alt={duplicate ? "" : item.title} fill sizes="(max-width: 600px) 160px, 235px" unoptimized/></div><figcaption>{item.title}</figcaption></figure>)}</div>;
}
export default function Home() {
  return <main className="cp-home cp-sales">
    <a href="#inicio" className="cp-home-skip">Pular para o conteúdo</a>
    <header className="cp-home-header"><div className="cp-home-nav">
      <Brand/>
      <nav aria-label="Seções" className="cp-home-nav-links"><a href="#modelos">Modelos</a><a href="#como-funciona">Como funciona</a><Suspense fallback={null}><HomePlanLink/></Suspense></nav>
      <div className="cp-home-header-actions"><PublicAccountAccess/></div>
    </div></header>
    <section id="inicio" className="cp-home-hero cps-hero" data-motion="false" aria-labelledby="home-title">
      <div className="cp-home-wrap cp-hero-grid">
        <div className="cp-hero-copy">
          <p className="cp-home-kicker">Convites digitais e gestão de convidados</p>
          <h1 id="home-title">Convide melhor.<br/><em>Organize sem complicação.</em></h1>
          <p className="cp-home-lead">Crie um convite digital incrível, envie pelo WhatsApp e descubra quem vai ao seu evento. Tudo em um só lugar.</p>
          <div className="cp-home-actions"><CreateLink children="Começar gratuitamente"/><a href="#modelos" className="cp-home-secondary">Ver inspirações</a></div>
          <p className="cp-hero-note"><Check size={17} aria-hidden="true"/> Crie e visualize grátis. Escolha como publicar depois.</p>
          <HomeMotion/>
        </div>
        <div className="cps-hero-visual">
          <div className="cps-hero-bg"><Image src="/invite-assets/casal.jpg" alt="Casal celebrando seu casamento" fill priority sizes="(max-width: 800px) 90vw, 50vw"/></div>
          <div className="cps-phone cp-hero-photo"><Image src="/invite-assets/colecao/jardim-botanico.svg" alt="Arte de inspiração para convite digital" fill sizes="240px" unoptimized/></div>
          <div className="cps-hero-badge cp-hero-tag"><Check size={22} aria-hidden="true"/><div><strong>Presença confirmada</strong><small>Respostas em um só lugar</small></div></div>
          <span className="cps-visual-label">Composição ilustrativa</span>
        </div>
      </div>
      <div className="cp-home-wrap cps-benefit-line"><span><Check size={16}/> Sem precisar de designer</span><span><Check size={16}/> Compartilhamento por link</span><span><Check size={16}/> Confirmação de presença</span></div>
    </section>
    <section id="solucoes" className="cp-home-section cps-solutions"><div className="cp-home-wrap">
      <div className="cps-section-intro"><p className="cp-home-kicker">Menos trabalho, mais tempo</p><h2 className="cp-home-heading">Organizar um evento não precisa ser complicado.</h2></div>
      <div className="cps-split"><div className="cps-photo" data-sales-image><Image src="/invite-assets/mesa.jpg" alt="Mesa preparada para uma celebração" fill sizes="(max-width: 800px) 90vw, 50vw"/></div>
        <div className="cps-solutions-list">
          <article data-sales-reveal><MessageCircle aria-hidden="true"/><div><h3>Cansado de cobrar confirmações?</h3><p>Seus convidados respondem pelo convite. Você acompanha tudo pelo painel.</p></div></article>
          <article data-sales-reveal><Users aria-hidden="true"/><div><h3>Perdido entre listas e mensagens?</h3><p>Centralize convidados, acompanhantes e informações do evento em um só lugar.</p></div></article>
          <article data-sales-reveal><Gift aria-hidden="true"/><div><h3>Quer surpreender sem complicar?</h3><p>Personalize seu convite, use efeitos de abertura e compartilhe em poucos passos.</p></div></article>
          <CreateLink/>
        </div>
      </div>
    </div></section>
    <section id="modelos" className="cp-home-section cps-gallery"><div className="cp-home-wrap cps-section-intro">
      <p className="cp-home-kicker">Um estilo para cada momento</p><h2 className="cp-home-heading">Encontre a inspiração para seu evento.</h2><p className="cp-home-lead">Do casamento à festa infantil, deixe cada detalhe com a sua identidade.</p>
    </div><div className="cps-gallery-window" tabIndex={0} role="region" aria-label="Galeria de inspirações, deslize para explorar"><div className="cps-gallery-flow"><Gallery/><Gallery duplicate/></div></div>
    <div className="cp-home-wrap cps-gallery-bottom"><CreateLink children="Criar com meu estilo"/><small>Artes ilustrativas da coleção de convites.</small></div></section>
    <section id="como-funciona" className="cp-home-section cp-home-steps cps-steps"><div className="cp-home-wrap">
      <div className="cps-section-intro"><p className="cp-home-kicker">Simples de verdade</p><h2 className="cp-home-heading">Seu convite em três passos.</h2></div>
      <div className="cp-step-grid">{steps.map((step,index)=><article key={step.title} className="cp-step"><Image src={step.image} alt="" width={560} height={340} unoptimized className="cp-step-image"/><div className="cp-step-content"><span className="cp-step-num">0{index+1}</span><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div>
    </div></section>
    <Suspense fallback={null}><HomePlans/></Suspense>
    <section id="faq" className="cp-home-section cp-home-faq"><div className="cp-home-wrap cp-faq-grid"><div><p className="cp-home-kicker">Perguntas frequentes</p><h2 className="cp-home-heading">Tudo claro para começar.</h2></div><div className="cp-faq-list">{questions.map(({q,a})=><details key={q}><summary>{q}<ChevronDown size={19} aria-hidden="true"/></summary><p>{a}</p></details>)}</div></div></section>
    <section id="organizador" className="cp-home-final cps-final"><div className="cp-home-wrap"><div className="cps-final-content"><div className="cps-final-photo" data-sales-image><Image src="/invite-assets/festa.jpg" alt="" fill sizes="100vw"/></div><div className="cps-final-copy"><h2 className="cp-home-heading">Menos preocupação.<br/>Mais celebração.</h2><p className="cp-home-lead">O seu próximo evento começa aqui.</p><CreateLink children="Criar meu convite agora"/></div></div></div></section>
    <footer className="cp-home-footer"><div className="cp-home-wrap"><Brand/><nav aria-label="Rodapé"><Link href="/entrar">Organizador</Link><Link href="/convidado/entrar">Recebi um convite</Link><Link href="/privacidade">Privacidade</Link></nav></div></footer>
    <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}/>
  </main>;
}
