import type { MarketingProvider } from "@/lib/marketing-settings";

export const providerInfo = {
  "google-ads": {
    name: "Google Ads", subtitle: "Google, YouTube e Rede de Display", description: "Crie públicos de remarketing a partir das visitas autorizadas.",
    logo: "https://upload.wikimedia.org/wikipedia/commons/c/cc/Google_Ads_icon.svg",
    url: "https://ads.google.com/", diagnostic: "https://tagassistant.google.com/", documentation: "https://support.google.com/google-ads/answer/2476688?hl=pt-BR",
    label: "ID da tag de publicidade", placeholder: "AW-123456789", pattern: "AW-[0-9]{5,20}",
    steps: ["Entre na conta Google Ads da sua empresa.", "Abra Ferramentas > Gerenciador de públicos-alvo > Suas fontes de dados (ou Gerenciador de dados > Tag do Google, conforme a interface).", "Configure a tag do Google para coletar visitas ao site. Em instalação manual, copie somente o identificador AW-…; não cole o código inteiro.", "Salve o identificador no ConvitePlus. Clique em Preparar teste e abra o Google Tag Assistant. Conecte-o à URL de teste exibida, clique em Enviar evento de teste e confira o destino AW e o evento.", "Volte ao painel e confirme o recebimento somente depois de verificar o diagnóstico. Ative a integração e crie seus segmentos de visitantes e campanhas no Google Ads."],
  },
  "meta-pixel": {
    name: "Meta Pixel", subtitle: "Facebook e Instagram", description: "Crie públicos personalizados de visitantes para campanhas da Meta.",
    logo: "https://upload.wikimedia.org/wikipedia/commons/0/05/Meta_Platforms_Inc._logo_%28cropped%29.svg",
    url: "https://business.facebook.com/events_manager2/", diagnostic: "https://business.facebook.com/events_manager2/", documentation: "https://business.facebook.com/business/tools/meta-pixel",
    label: "ID do Pixel / conjunto de dados web", placeholder: "123456789012345", pattern: "[0-9]{5,25}",
    steps: ["Entre no Gerenciador de Eventos da Meta com sua conta empresarial.", "Escolha Conectar dados > Web e crie ou selecione um conjunto de dados com Pixel da Meta.", "Abra Configurações do conjunto de dados e copie o ID numérico. Desative correspondência avançada automática e coleta automática de eventos para esta integração.", "Salve o ID no ConvitePlus. Clique em Preparar teste. No Gerenciador de Eventos, selecione Eventos de teste, abra a URL de teste e clique em Enviar evento de teste. Confira o evento ConvitePlusIntegrationTest.", "Volte ao painel, confirme o recebimento e ative a integração. Crie públicos personalizados de visitantes no Gerenciador de Anúncios."],
  },
} satisfies Record<MarketingProvider, { name: string; subtitle: string; description: string; logo: string; url: string; diagnostic: string; documentation: string; label: string; placeholder: string; pattern: string; steps: string[] }>;
