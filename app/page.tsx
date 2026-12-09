import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarCheck, Gift, Users, Palette, Link2 } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import { GoogleOrganizerOneTap } from "@/components/auth/google-organizer-one-tap";
import { BrandFilm } from "@/components/home/brand-film";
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


const features = [
  { icon: Palette, title: "Dê forma à sua ideia.", text: "Escolha um modelo e personalize textos, fontes, imagens e cores no Studio." },
  { icon: Link2, title: "O convite chega mais longe.", text: "Compartilhe o link com as pessoas que você quer reunir." },
  { icon: CalendarCheck, title: "Saiba quem vai chegar.", text: "Acompanhe as confirmações de presença no painel do organizador." },
  { icon: Gift, title: "Mais carinho, menos trabalho.", text: "Organize sua lista de presentes e os detalhes da celebração." },
];

export default function Home() {
  return <main className="cp-home">
    <a href="#modelos" className="cp-home-skip">Pular apresentação</a>
    <header className="cp-home-header">
      <div className="cp-home-nav">
        <Link href="/" className="cp-home-brand"><BrandLogo icon alt="" width={64} height={64} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link>
        <nav aria-label="Seções" className="cp-home-nav-links"><a href="#modelos">Modelos</a><a href="#benefits">Recursos</a><a href="#planos">Planos</a></nav>
        <div className="cp-home-header-actions"><PublicAccountAccess/><a href="#planos" className="cp-home-header-cta">Começar <ArrowUpRight size={14}/></a></div>
      </div>
    </header>
    <BrandFilm/>
    <HomeModelExperience/>
    <section id="benefits" className="cp-home-section cp-home-features">
      <div className="cp-home-wrap">
        <p className="cp-home-kicker">03 / De ponta a ponta</p>
        <h2 className="cp-home-heading">O melhor da festa<br/>é poder <em>vivê-la.</em></h2>
        <p className="cp-home-lead">Da primeira ideia à confirmação de presença, o ConvitePlus reúne o que você precisa para organizar seus momentos especiais.</p>
        <div className="cp-home-feature-grid">{features.map(({icon:Icon,title,text},i)=><article key={title} className="cp-home-feature">
          <div className="cp-home-feature-top"><Icon size={35} strokeWidth={1.4}/><span>0{i+1}</span></div>
          <h3>{title}</h3><p>{text}</p>
        </article>)}</div>
        <div className="cp-home-proof"><Users size={24}/><p>O seu evento, os seus convidados. Acompanhe as respostas sem criar listas paralelas.</p><Link href="/entrar">Conheça o painel <ArrowUpRight size={16}/></Link></div>
      </div>
    </section>
    <section id="planos" className="cp-home-section cp-home-plans"><div className="cp-home-wrap">
      <p className="cp-home-kicker">04 / Sua escolha</p><h2 className="cp-home-heading">Celebre do seu jeito.</h2>
      <p className="cp-home-lead">Crie e visualize gratuitamente. Escolha créditos avulsos ou uma assinatura mensal para publicar.</p>
      <Suspense fallback={<p role="status" className="cp-home-notice">Consultando as ofertas disponíveis…</p>}><HomePlans/></Suspense>
    </div></section>
    <section id="about" className="cp-home-final"><div className="cp-home-wrap">
      <p className="cp-home-kicker">O próximo capítulo é seu</p><h2 className="cp-home-heading">A vida merece<br/>ser celebrada.</h2>
      <p className="cp-home-lead">Comece pelo convite. Faça o restante acontecer.</p>
      <Link href="/entrar" className="cp-home-primary" data-home-cta="create">Criar meu convite <ArrowUpRight size={19}/></Link>
      <div className="cp-home-login" id="organizador"><p className="cp-home-kicker">Já tem conta?</p><div className="cp-home-google"><GoogleOrganizerOneTap /></div><Link href="/entrar" className="cp-home-secondary">Entrar como organizador</Link><Link href="/convidado/entrar" className="cp-home-secondary">Recebi um convite</Link></div>
    </div></section>
    <footer className="cp-home-footer"><div className="cp-home-wrap"><Link href="/" className="cp-home-brand"><BrandLogo icon alt="" width={48} height={48} className="cp-home-brand-icon"/><span>Convite<span>Plus</span></span></Link><p>Mais perto de quem faz cada momento valer a pena.</p><nav aria-label="Rodapé"><a href="#modelos">Modelos</a><a href="#planos">Planos</a><Link href="/entrar">Organizador</Link><Link href="/convidado/entrar">Convidado</Link></nav></div></footer>
    <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}/>
  </main>;
}
