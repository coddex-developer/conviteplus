import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Image from "next/image";
import { Accordion } from "@base-ui/react/accordion";
import Link from "next/link";
import {
  ArrowUpRight,
  MessageCircle,
  Users,
  Gift,
  ChevronDown,
  ArrowDown,
} from "lucide-react";
import { HomeBrand } from "@/components/home/home-brand";
import { HomeAnalytics } from "@/components/home-analytics";
import { PublicAccountAccess } from "@/components/public-account-access";
import {
  Showcase,
  Process,
  Finale,
  SectionNav,
} from "@/components/home/home-showcase";
import { HomeInteractiveDemo } from "@/components/home/home-interactive-demo";
import { publicSiteOrigin, homeDescription } from "@/lib/public-site-seo";
import "./styles/home-sales.css";
import "./styles/laurel.css";

import { readBrandSettings } from "@/lib/brand-logo";
import { DEFAULT_BRAND_NAME } from "@/lib/brand-presentation";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const origin = publicSiteOrigin();
  let name = DEFAULT_BRAND_NAME;
  try {
    name = (await readBrandSettings()).presentation.name ?? name;
  } catch {
    /* Keep fallback available. */
  }
  const homeTitle =
    "Convites digitais interativos com confirmação de presença | " + name;
  return {
    title: homeTitle,
    description: homeDescription,
    ...(origin
      ? { metadataBase: new URL(origin), alternates: { canonical: "/" } }
      : {}),
    openGraph: {
      title: homeTitle,
      description: homeDescription,
      type: "website",
      locale: "pt_BR",
      siteName: name,
      ...(origin
        ? {
            url: origin,
            images: [{ url: origin + "/images/logo.png", alt: name }],
          }
        : {}),
    },
    twitter: {
      card: "summary",
      title: homeTitle,
      description: homeDescription,
    },
    robots: { index: true, follow: true },
  };
}

const weddingPreview = "/images/home/wedding-invitation-preview.avif";
const examples = [
  {
    title: "Casamentos",
    headline: "Uma celebração especial",
    detail: "Celebre o amor em cada detalhe.",
    photo: "/invite-assets/casal.jpg",
    date: "12 • JUN • 2027",
    theme: "wedding",
  },
  {
    title: "Aniversários",
    headline: "Mariana faz 30!",
    detail: "Uma festa do seu jeito.",
    photo: "/invite-assets/bolo.jpg",
    date: "18 • JUL • 2027",
    theme: "birthday",
  },
  {
    title: "Chá de bebê",
    headline: "À espera de Noah",
    detail: "O amor cresce a cada dia.",
    photo: "/invite-assets/ursinho.jpg",
    date: "22 • AGO • 2027",
    theme: "baby",
  },
  {
    title: "Festas infantis",
    headline: "Luna faz 5!",
    detail: "Uma aventura cheia de magia.",
    photo: "/invite-assets/baloes.jpg",
    date: "05 • SET • 2027",
    theme: "kids",
  },
  {
    title: "Chá revelação",
    headline: "Menino ou menina?",
    detail: "Compartilhe a surpresa.",
    photo: "/invite-assets/colecao/dois-palpites.svg",
    date: "10 • OUT • 2027",
    theme: "reveal",
  },
  {
    title: "Formaturas",
    headline: "Uma nova conquista",
    detail: "Celebre um novo capítulo.",
    photo: "/invite-assets/formatura.jpg",
    date: "11 • DEZ • 2027",
    theme: "graduation",
  },
];
const steps = [
  {
    title: "Crie seu convite",
    text: "Escolha um estilo e personalize com os detalhes do evento.",
    image: "/images/home/personalize.svg",
  },
  {
    title: "Compartilhe o link",
    text: "Publique e envie pelo WhatsApp ou onde preferir.",
    image: "/images/home/share.svg",
  },
  {
    title: "Acompanhe as respostas",
    text: "Veja as confirmações de presença no seu painel.",
    image: "/images/home/guests.svg",
  },
];
const questions = [
  {
    q: "Preciso pagar para começar?",
    a: "Não. Você pode criar e visualizar seu convite gratuitamente. Para publicar, escolha uma oferta de créditos ou assinatura disponível.",
  },
  {
    q: "Meu convidado precisa instalar um aplicativo?",
    a: "Não. O convite é acessado pelo link, no navegador.",
  },
  {
    q: "Posso criar pelo celular?",
    a: "Sim. Você pode criar seu convite e acompanhar seu evento pelo navegador do celular.",
  },
  {
    q: "Como acompanho as confirmações?",
    a: "As respostas dos convidados ficam disponíveis no painel do organizador.",
  },
];
function CreateLink({ children = "Criar meu convite" }: { children?: string }) {
  return (
    <Link href="/entrar" data-home-cta="create" className="leaf-action">
      {children}
      <ArrowUpRight size={19} aria-hidden="true" />
    </Link>
  );
}
async function DynamicMetadataMarker() {
  await connection();
  return null;
}

export default function Home() {
  return (
    <main className="cp-home cp-sales laurel">
      <Suspense fallback={null}>
        <DynamicMetadataMarker />
      </Suspense>
      <a href="#inicio" className="cp-home-skip">
        Pular para o conteúdo
      </a>
      <header className="cp-home-header">
        <div className="cp-home-nav">
          <HomeBrand />
          <SectionNav />
          <div className="cp-home-header-actions">
            <PublicAccountAccess />
          </div>
        </div>
      </header>

      <section id="inicio" aria-labelledby="home-title">
        <div className="leaf-intro" aria-hidden="true" inert>
          <HomeBrand />
        </div>
        <p className="leaf-note">
          Crie e visualize grátis. Escolha como publicar depois.
        </p>
        <h1 id="home-title">
          Momentos únicos. <em>Convites à altura.</em>
        </h1>
        <p className="leaf-lead">
          Crie convites digitais interativos, compartilhe o link e acompanhe as
          confirmações em um só lugar.
        </p>
        <div className="leaf-actions">
          <CreateLink>Começar gratuitamente</CreateLink>
          <a href="#modelos">
            Explorar convites <ArrowDown size={16} />
          </a>
        </div>
        <Showcase items={examples} hero />
      </section>
      <section id="como-funciona" className="leaf-block">
        <h2>
          Da ideia <em>ao grande dia.</em>
        </h2>
        <Process steps={steps} />
      </section>
      <section id="modelos" className="leaf-block">
        <h2>
          Um estilo para <em>cada momento.</em>
        </h2>
        <Showcase items={examples} />
        <CreateLink>Criar com meu estilo</CreateLink>
        <small>Exemplos ilustrativos de personalização.</small>
      </section>
      <HomeInteractiveDemo previewSrc={weddingPreview} />
      <section id="solucoes" className="leaf-block leaf-split">
        <Image
          src="/invite-assets/mesa.jpg"
          alt="Mesa preparada para uma celebração"
          width={540}
          height={610}
        />
        <div>
          <h2>
            Menos trabalho, <em>mais tempo.</em>
          </h2>
          <article>
            <MessageCircle aria-hidden="true" />
            <div>
              <h3>Cansado de cobrar confirmações?</h3>
              <p>
                Seus convidados respondem pelo convite. Você acompanha tudo pelo
                painel.
              </p>
            </div>
          </article>
          <article>
            <Users aria-hidden="true" />
            <div>
              <h3>Perdido entre listas e mensagens?</h3>
              <p>
                Centralize convidados, acompanhantes e informações do evento em
                um só lugar.
              </p>
            </div>
          </article>
          <article>
            <Gift aria-hidden="true" />
            <div>
              <h3>Quer surpreender sem complicar?</h3>
              <p>
                Personalize seu convite, use efeitos de abertura e compartilhe
                em poucos passos.
              </p>
            </div>
          </article>
          <CreateLink />
        </div>
      </section>
      <section id="faq" className="leaf-block leaf-split">
        <div>
          <h2>
            Antes de <em>começar.</em>
          </h2>
          <Image
            src="/home/ramo-500.webp"
            alt=""
            width={300}
            height={330}
            unoptimized
          />
        </div>
        <Accordion.Root className="leaf-faq-list" multiple={false}>
          {questions.map(({ q, a }) => (
            <Accordion.Item key={q} className="leaf-faq-item">
              <Accordion.Header>
                <Accordion.Trigger className="leaf-faq-trigger">
                  {q}
                  <ChevronDown size={19} aria-hidden="true" />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel className="leaf-faq-panel">
                <p>{a}</p>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      </section>
      <Finale>
        <h2>
          O próximo grande momento
          <br /> começa com um convite.
        </h2>
        <CreateLink>Criar meu convite agora</CreateLink>
      </Finale>
      <footer className="leaf-footer">
        <div className="leaf-row">
          <HomeBrand />
          <nav aria-label="Rodapé">
            <Link href="/entrar">Organizador</Link>
            <Link href="/convidado/entrar">Recebi um convite</Link>
            <Link href="/privacidade">Privacidade</Link>
            <a href="#inicio">Voltar ao topo ↑</a>
          </nav>
        </div>
      </footer>
      <HomeAnalytics
        measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
      />
    </main>
  );
}
