import type { Metadata } from "next";
import Link from "next/link";
import { PublicSiteHeader } from "@/components/public-site-header";

export const metadata: Metadata = { title: "Privacidade e cookies | ConvitePlus", description: "Entenda as preferências de análise e publicidade do ConvitePlus." };
export default function PrivacyPage() {
  return <main className="min-h-screen bg-app-canvas text-app-ink">
    <PublicSiteHeader />
    <article className="mx-auto max-w-3xl space-y-6 px-5 py-12">
      <h1 className="font-heading text-3xl font-semibold">Privacidade e cookies</h1>
      <p>Esta página explica as tecnologias opcionais de análise e publicidade usadas na página inicial do ConvitePlus.</p>
      <section className="space-y-2"><h2 className="font-heading text-xl font-semibold">Tecnologias essenciais</h2><p>O site utiliza tecnologias de sessão, segurança e preferências para funcionar. Elas não dependem da autorização de publicidade.</p></section>
      <section className="space-y-2"><h2 className="font-heading text-xl font-semibold">Análise de visitas</h2><p>Quando disponível e autorizada, a integração com Google Analytics mede visitas, interações e engajamento na página inicial.</p></section>
      <section className="space-y-2"><h2 className="font-heading text-xl font-semibold">Publicidade personalizada</h2><p>Quando disponível e autorizada, a tag do Google Ads e o Pixel da Meta registram visitas e interações com a página inicial para formar públicos de remarketing e medir campanhas. Os provedores podem usar identificadores do navegador, cookies, endereço IP, informações do dispositivo e eventos de navegação. Esta integração não envia nomes, e-mails, dados de convidados ou pagamentos como parâmetros de publicidade.</p><p>Saiba mais em <a className="underline" href="https://policies.google.com/privacy?hl=pt-BR" target="_blank" rel="noopener noreferrer">Privacidade do Google</a> e <a className="underline" href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener noreferrer">Política de Privacidade da Meta</a>.</p></section>
      <section className="space-y-2"><h2 className="font-heading text-xl font-semibold">Como controlar suas escolhas</h2><p>Você pode recusar categorias opcionais ou alterar suas escolhas no rodapé da página inicial. Sua preferência é lembrada no navegador por até 180 dias. A revogação impede novas coletas desta integração, mas não elimina automaticamente dados anteriormente recebidos pelas plataformas.</p><Link className="font-semibold text-app-brand-ink underline" href="/">Voltar à página inicial para ajustar preferências</Link></section>
      <p>Para dúvidas sobre privacidade, consulte a <Link className="underline" href="/ajuda">Central de Ajuda</Link>.</p>
    </article>
  </main>;
}
