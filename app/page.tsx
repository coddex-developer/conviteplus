import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Check, Play, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import { HomeModelExperience } from "@/components/home/model-experience";
import { HomePlans } from "@/components/home/home-plans";
import { publicSiteOrigin, homeTitle, homeDescription } from "@/lib/public-site-seo";

const origin = publicSiteOrigin();
export const metadata: Metadata = {
  title: homeTitle, description: homeDescription,
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" } } : {}),
  openGraph: { title: homeTitle, description: homeDescription, type: "website", locale: "pt_BR", siteName: "ConvitePlus", ...(origin ? { url: origin, images: [{ url: origin + "/images/logo.png", alt: "ConvitePlus" }] } : {}) },
  twitter: { card: "summary", title: homeTitle, description: homeDescription },
  robots: { index: true, follow: true },
};

const steps = [
  {number:"01", title:"Escolha o seu estilo", text:"Explore os modelos do Studio e encontre aquele que combina com a sua celebração.", image:"/images/home/wedding.webp", alt:"Flores e alianças em uma composição de casamento"},
  {number:"02", title:"Deixe tudo com a sua cara", text:"Edite cores, textos, fontes e imagens. Escolha também como o seu convite será revelado.", image:"/images/home/personalize.svg", alt:"Ilustração de cartões e amostras de cores"},
  {number:"03", title:"Compartilhe e surpreenda", text:"Publique seu convite e envie o link para os convidados. Acompanhe as confirmações em um só lugar.", image:"/images/home/share.svg", alt:"Ilustração de um convite sendo compartilhado"},
];

const questions = [
  {q:"Preciso pagar para começar?",a:"Não. Você pode criar, personalizar e visualizar seu convite gratuitamente. Para publicar, escolha uma das ofertas de créditos ou assinatura disponíveis."},
  {q:"Posso escolher um efeito diferente do modelo?",a:"Sim. No Studio, personalize a aparência e escolha os efeitos de abertura disponíveis de forma independente."},
  {q:"Como meus convidados recebem o convite?",a:"Após publicar, compartilhe o link do convite pelos aplicativos de mensagem ou outros canais de sua preferência."},
  {q:"Consigo acompanhar as confirmações?",a:"Sim. O painel do organizador reúne os convidados e suas confirmações de presença para facilitar a organização."},
  {q:"Posso criar pelo celular?",a:"Você pode acessar o ConvitePlus pelo navegador do celular, escolher e personalizar seu convite e acompanhar seu evento."},
];

export default function Home() {
  return <main className="cp-home">
    <a href="#inicio" className="cp-home-skip">Pular para o conteúdo</a>
    <header className="cp-home-header">
      <div className="cp-home-nav">
        <Link href="/" className="cp-home-brand" aria-label="ConvitePlus, página inicial"><BrandLogo icon alt="" width={48} height={48} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link>
        <nav aria-label="Seções" className="cp-home-nav-links"><a href="#modelos">Experimente</a><a href="#como-funciona">Como funciona</a><a href="#benefits">Recursos</a><a href="#planos">Planos</a><a href="#faq">Dúvidas</a></nav>
        <div className="cp-home-header-actions"><PublicAccountAccess/><Link href="/entrar" data-home-cta="create" className="cp-home-header-cta">Criar convite <ArrowUpRight size={14} aria-hidden="true"/></Link></div>
      </div>
    </header>

    <section id="inicio" className="cp-film cp-home-hero" data-motion="false" aria-labelledby="home-title">
      <div className="cp-home-wrap cp-hero-grid">
        <div className="cp-hero-copy">
          <p className="cp-home-kicker"><Sparkles size={16} aria-hidden="true"/> Uma nova forma de convidar</p>
          <h1 id="home-title">Sua celebração merece uma primeira impressão <em>inesquecível.</em></h1>
          <p className="cp-home-lead">Crie convites digitais interativos, surpreenda desde o primeiro toque e organize seu evento em um só lugar.</p>
          <div className="cp-home-actions"><Link href="/entrar" data-home-cta="create" className="cp-home-primary">Criar meu convite <ArrowUpRight size={20} aria-hidden="true"/></Link><a href="#modelos" className="cp-home-secondary"><Play size={16} aria-hidden="true"/> Experimentar um convite</a></div>
          <p className="cp-hero-note"><Check size={16} aria-hidden="true"/> Crie e visualize gratuitamente. Publique quando estiver pronto.</p>
        </div>
        <div className="cp-hero-art">
          <Image src="/images/home/hero.webp" alt="Composição artística de convite digital de quinze anos, envelope roxo com selo dourado, balões e fitas" width={460} height={204} priority unoptimized className="cp-hero-photo"/>
          <div className="cp-hero-tag"><span aria-hidden="true">✦</span><div><strong>A surpresa começa aqui.</strong><small>Uma experiência em cada convite</small></div></div>
          <span className="cp-hero-caption">Composição artística ilustrativa</span>
        </div>
      </div>
      <div className="cp-home-wrap"><div className="cp-value-strip"><span><Check size={17} aria-hidden="true"/> Efeitos interativos</span><span><Check size={17} aria-hidden="true"/> Personalização</span><span><Check size={17} aria-hidden="true"/> Confirmação de presença</span><span><Check size={17} aria-hidden="true"/> Compartilhamento por link</span></div></div>
    </section>

    <HomeModelExperience/>

    <section id="como-funciona" className="cp-home-section cp-home-steps"><div className="cp-home-wrap">
      <p className="cp-home-kicker">Da ideia à celebração</p><h2 className="cp-home-heading">Três passos. <em>Um momento único.</em></h2>
      <p className="cp-home-lead">Não é preciso ser designer para criar algo especial.</p>
      <div className="cp-step-grid">{steps.map(step=><article key={step.number} className="cp-step">
        <Image src={step.image} alt={step.alt} width={560} height={340} unoptimized className="cp-step-image"/>
        <div className="cp-step-content"><span className="cp-step-num">{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></div>
      </article>)}</div>
      <Link href="/entrar" data-home-cta="create" className="cp-home-primary">Começar a criar <ArrowUpRight size={18} aria-hidden="true"/></Link>
    </div></section>

    <section id="benefits" className="cp-home-section cp-home-features"><div className="cp-home-wrap">
      <p className="cp-home-kicker">Beleza e praticidade</p><h2 className="cp-home-heading">Muito além <em>de um convite.</em></h2>
      <p className="cp-home-lead">Encante quem recebe. Simplifique a vida de quem organiza.</p>
      <div className="cp-benefit-grid">
        <article className="cp-benefit cp-benefit-main"><div><p className="cp-home-kicker">O seu Studio</p><h3>Uma criação que é só sua.</h3><p>Explore estilos e personalize textos, fontes, fotos, cores e efeitos de abertura.</p><a href="#modelos" className="cp-inline-link">Experimente a personalização <ArrowUpRight size={16} aria-hidden="true"/></a></div><Image src="/images/home/personalize.svg" alt="Composição ilustrativa de convites e paletas de personalização" width={560} height={340} unoptimized/></article>
        <article className="cp-benefit"><Image src="/images/home/guests.svg" alt="Ilustração conceitual de lista de convidados e confirmações" width={560} height={340} unoptimized/><div><h3>Saiba quem vem.</h3><p>Acompanhe as confirmações de presença no painel do organizador.</p></div></article>
        <article className="cp-benefit"><Image src="/images/home/share.svg" alt="Ilustração conceitual de compartilhamento do convite" width={560} height={340} unoptimized/><div><h3>Um link. Muitas emoções.</h3><p>Compartilhe seu convite e reúna as pessoas que fazem parte da sua história.</p></div></article>
        <article className="cp-benefit"><Image src="/images/brand/premium-crown.webp" alt="" width={400} height={260} unoptimized className="cp-benefit-object"/><div><h3>Uma abertura especial.</h3><p>Escolha entre envelope, balões e outros efeitos disponíveis para surpreender.</p></div></article>
        <article className="cp-benefit"><Image src="/images/dashboard/calendar.webp" alt="" width={400} height={260} unoptimized className="cp-benefit-object"/><div><h3>Cada detalhe no lugar.</h3><p>Organize as informações do evento, a lista de presentes e a contagem regressiva.</p></div></article>
      </div>
      <Link href="/entrar" data-home-cta="create" className="cp-home-primary">Conhecer o Studio <ArrowUpRight size={18} aria-hidden="true"/></Link>
    </div></section>

    <section id="planos" className="cp-home-section cp-home-plans"><div className="cp-home-wrap">
      <p className="cp-home-kicker">Sua escolha, seu momento</p><h2 className="cp-home-heading">Crie primeiro. <em>Decida depois.</em></h2>
      <p className="cp-home-lead">Comece gratuitamente. Escolha créditos avulsos ou uma assinatura mensal quando quiser publicar seus convites.</p>
      <Suspense fallback={<p role="status" className="cp-home-notice">Consultando as ofertas disponíveis…</p>}><HomePlans/></Suspense>
    </div></section>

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
    <footer className="cp-home-footer"><div className="cp-home-wrap"><Link href="/" className="cp-home-brand"><BrandLogo icon alt="" width={48} height={48} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link><p>Mais perto de quem faz cada momento valer a pena.</p><nav aria-label="Rodapé"><a href="#modelos">Experimente</a><a href="#planos">Planos</a><Link href="/entrar">Organizador</Link><Link href="/convidado/entrar">Convidado</Link><Link href="/privacidade">Privacidade</Link></nav></div></footer>
    <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}/>
  </main>;
}
