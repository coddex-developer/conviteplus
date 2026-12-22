import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Image from "next/image";
import { Accordion } from "@base-ui/react/accordion";
import Link from "next/link";
import { ArrowUpRight, Check, MessageCircle, Users, Gift, ChevronDown, ArrowDown } from "lucide-react";
import { HomeBrand } from "@/components/home/home-brand";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import { HomeMotion } from "@/components/home/home-motion";
import { HomeHeroPreview } from "@/components/home/home-hero-preview";
import { HomeInteractiveDemo } from "@/components/home/home-interactive-demo";
import { publicSiteOrigin, homeDescription } from "@/lib/public-site-seo";
import "./styles/home-sales.css";

import { readBrandSettings } from "@/lib/brand-logo";
import { DEFAULT_BRAND_NAME } from "@/lib/brand-presentation";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const origin=publicSiteOrigin();
  let name=DEFAULT_BRAND_NAME;try{name=(await readBrandSettings()).presentation.name??name;}catch{/* Keep fallback available. */}
  const homeTitle="Convites digitais interativos com confirmação de presença | "+name;
  return {
  title: homeTitle, description: homeDescription,
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" } } : {}),
  openGraph: { title: homeTitle, description: homeDescription, type: "website", locale: "pt_BR", siteName: name, ...(origin ? { url: origin, images: [{ url: origin + "/images/logo.png", alt: name }] } : {}) },
  twitter: { card: "summary", title: homeTitle, description: homeDescription },
  robots: { index: true, follow: true },
  };
}


const weddingPreview = "/images/home/wedding-invitation-preview.avif";
const examples = [
  { title: "Casamentos", headline: "Uma celebração especial", detail: "Celebre o amor em cada detalhe.", photo: "/invite-assets/casal.jpg", date: "12 • JUN • 2027", theme: "wedding" },
  { title: "Aniversários", headline: "Mariana faz 30!", detail: "Uma festa do seu jeito.", photo: "/invite-assets/bolo.jpg", date: "18 • JUL • 2027", theme: "birthday" },
  { title: "Chá de bebê", headline: "À espera de Noah", detail: "O amor cresce a cada dia.", photo: "/invite-assets/ursinho.jpg", date: "22 • AGO • 2027", theme: "baby" },
  { title: "Festas infantis", headline: "Luna faz 5!", detail: "Uma aventura cheia de magia.", photo: "/invite-assets/baloes.jpg", date: "05 • SET • 2027", theme: "kids" },
  { title: "Chá revelação", headline: "Menino ou menina?", detail: "Compartilhe a surpresa.", photo: "/invite-assets/colecao/dois-palpites.svg", date: "10 • OUT • 2027", theme: "reveal" },
  { title: "Formaturas", headline: "Uma nova conquista", detail: "Celebre um novo capítulo.", photo: "/invite-assets/formatura.jpg", date: "11 • DEZ • 2027", theme: "graduation" },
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
function Gallery() {
  return <div className="cps-model-stack" aria-label="Inspirações de convites digitais">
    {examples.map((item, index) => <article key={item.theme} className="cps-model-card" data-model-theme={item.theme}>
      <div className="cps-model-backdrop" aria-hidden="true"><Image src={item.photo} alt="" fill sizes="(max-width: 800px) 92vw, 850px" unoptimized={item.photo.endsWith(".svg")}/></div>
      <div className="cps-model-copy"><span className="cps-editorial-index" aria-hidden="true">0{index+1} / 06</span><p className="cps-model-kicker">Convite digital</p><h3>{item.title}</h3><p>{item.detail}</p></div>
      <div className="cps-model-preview">
        {item.theme === "wedding" ? <Image src={weddingPreview} width={280} height={556} alt="Prévia do convite Uma celebração especial, com a fotografia do casal, data e local" className="cps-model-screenshot" unoptimized/> :
          <div className="cps-model-invite">
            <div className="cps-model-invite-photo"><Image src={item.photo} alt="" fill sizes="220px" unoptimized={item.photo.endsWith(".svg")}/></div>
            <div className="cps-model-invite-copy"><small>Você é nosso convidado!</small><strong>{item.headline}</strong><span>{item.date}</span><span className="cps-model-invite-rsvp">Confirme sua presença</span></div>
          </div>}
      </div>
    </article>)}
  </div>;
}
async function DynamicMetadataMarker() {
  await connection();
  return null;
}

export default function Home() {
  return <main className="cp-home cp-sales cps-editorial">
    <Suspense fallback={null}><DynamicMetadataMarker/></Suspense>
    <a href="#inicio" className="cp-home-skip">Pular para o conteúdo</a>
    <header className="cp-home-header"><div className="cp-home-nav">
      <HomeBrand/>
      <nav className="cps-editorial-nav" aria-label="Navegação da página"><a href="#solucoes">Recursos</a><a href="#modelos">Inspirações</a><a href="#como-funciona">Como funciona</a></nav>
      <div className="cp-home-header-actions"><PublicAccountAccess/></div>
    </div></header>
    <section id="inicio" className="cp-home-hero cps-hero" data-motion="false" aria-labelledby="home-title">
      <div className="cps-editorial-cover"><Image className="cps-cover-wedding" src="/invite-assets/casal.jpg" alt="" fill priority sizes="100vw"/><Image className="cps-cover-child" src="/invite-assets/infantil/galinha-pintadinha-quintal.webp" alt="" fill sizes="100vw"/></div>
      <div className="cp-home-wrap cp-hero-grid">
        <div className="cp-hero-copy">
          <h1 id="home-title">Momentos únicos.<br/><em>Convites à altura.</em></h1>
          <p className="cp-home-lead">Transforme a expectativa em experiência. Crie convites digitais interativos, compartilhe o link e acompanhe as confirmações em um só lugar.</p>
          <div className="cp-home-actions"><CreateLink>Começar gratuitamente</CreateLink><a href="#modelos" className="cp-home-secondary">Explorar convites <ArrowDown size={17} aria-hidden="true"/></a></div>
          <p className="cp-hero-note"><Check size={17} aria-hidden="true"/> Crie e visualize grátis. Escolha como publicar depois.</p>
          <HomeMotion/>
        </div>
        <div className="cps-hero-visual">
          <div className="cps-editorial-orbit" aria-hidden="true"/>
          <HomeHeroPreview weddingPreview={weddingPreview}/>
          <div className="cps-hero-badge cp-hero-tag"><Check size={22} aria-hidden="true"/><div><strong>Presença confirmada</strong><small>Respostas em um só lugar</small></div></div>
          <span className="cps-visual-label">Prévia ilustrativa</span>
        </div>
      </div>
      <div className="cp-home-wrap cps-editorial-bottom"><a href="#solucoes" className="cps-editorial-discover"><ArrowDown size={18} aria-hidden="true"/> Descubra a experiência</a><span>Crie. Compartilhe. Celebre.</span></div>
    </section>
    <div className="cps-editorial-ribbon"><div className="cp-home-wrap cps-benefit-line"><span><Check size={16}/> Sem precisar de designer</span><span><Check size={16}/> Compartilhamento por link</span><span><Check size={16}/> Confirmação de presença</span></div></div>
    <section id="solucoes" className="cp-home-section cps-solutions"><div className="cp-home-wrap">
      <div className="cps-section-intro"><p className="cp-home-kicker">Menos trabalho, mais tempo</p><h2 className="cp-home-heading">Mais do que um convite. Uma experiência completa.</h2></div>
      <div className="cps-split"><div className="cps-photo" data-sales-image><Image src="/invite-assets/mesa.jpg" alt="Mesa preparada para uma celebração" fill sizes="(max-width: 800px) 90vw, 50vw"/></div>
        <div className="cps-solutions-list">
          <article data-sales-reveal><MessageCircle aria-hidden="true"/><div><h3>Cansado de cobrar confirmações?</h3><p>Seus convidados respondem pelo convite. Você acompanha tudo pelo painel.</p></div></article>
          <article data-sales-reveal><Users aria-hidden="true"/><div><h3>Perdido entre listas e mensagens?</h3><p>Centralize convidados, acompanhantes e informações do evento em um só lugar.</p></div></article>
          <article data-sales-reveal><Gift aria-hidden="true"/><div><h3>Quer surpreender sem complicar?</h3><p>Personalize seu convite, use efeitos de abertura e compartilhe em poucos passos.</p></div></article>
          <CreateLink/>
        </div>
      </div>
    </div></section>
    <HomeInteractiveDemo previewSrc={weddingPreview}/>
    <section id="modelos" className="cp-home-section cps-gallery"><div className="cp-home-wrap cps-section-intro">
      <p className="cp-home-kicker">Um estilo para cada momento</p><h2 className="cp-home-heading">Cada ocasião merece uma história.</h2><p className="cp-home-lead">Explore possibilidades e encontre um estilo que combina com a sua celebração.</p>
    </div><div className="cp-home-wrap"><Gallery/></div>
    <div className="cp-home-wrap cps-gallery-bottom"><CreateLink>Criar com meu estilo</CreateLink><small>Exemplos ilustrativos de personalização.</small></div></section>
    <section id="como-funciona" className="cp-home-section cp-home-steps cps-steps"><div className="cp-home-wrap">
      <div className="cps-section-intro"><p className="cp-home-kicker">Simples de verdade</p><h2 className="cp-home-heading">Da ideia ao grande dia.</h2></div>
      <div className="cp-step-grid">{steps.map((step,index)=><article key={step.title} className="cp-step"><Image src={step.image} alt="" width={560} height={340} unoptimized className="cp-step-image"/><div className="cp-step-content"><span className="cp-step-num">0{index+1}</span><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div>
    </div></section>
    <section id="faq" className="cp-home-section cp-home-faq"><div className="cp-home-wrap cp-faq-grid"><div><p className="cp-home-kicker">Perguntas frequentes</p><h2 className="cp-home-heading">Tudo claro para começar.</h2></div>
      <Accordion.Root className="cp-faq-list" multiple={false}>
        {questions.map(({q,a}) => (
          <Accordion.Item key={q} className="cp-faq-item">
            <Accordion.Header>
              <Accordion.Trigger className="cp-faq-trigger">
                {q}<ChevronDown size={19} aria-hidden="true"/>
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel className="cp-faq-panel"><p>{a}</p></Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </div></section>
    <section id="organizador" className="cp-home-final cps-final"><div className="cp-home-wrap"><div className="cps-final-content"><div className="cps-final-photo" data-sales-image><Image src="/invite-assets/festa.jpg" alt="" fill sizes="100vw"/></div><div className="cps-final-copy"><h2 className="cp-home-heading">O próximo grande momento<br/>começa com um convite.</h2><p className="cp-home-lead">O seu próximo evento começa aqui.</p><CreateLink>Criar meu convite agora</CreateLink></div></div></div></section>
    <footer className="cp-home-footer"><div className="cp-home-wrap"><HomeBrand/><nav aria-label="Rodapé"><Link href="/entrar">Organizador</Link><Link href="/convidado/entrar">Recebi um convite</Link><Link href="/privacidade">Privacidade</Link></nav></div></footer>
    <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}/>
  </main>;
}
