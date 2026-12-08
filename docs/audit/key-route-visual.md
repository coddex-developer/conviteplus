# Expansão da referência das rotas-chave

O novo teste `key-route-visual.spec.ts` prepara 23 rotas (46 casos em Chromium e WebKit): home, evento legado, catálogo/detalhe de ingressos, ajuda, login dos três papéis, eventos do organizador, estúdio e prévia de convite, estúdio/gestão de ingressos, assinatura, duas portarias, convites/carteira/conta do convidado e eventos/ingressos/configurações do admin. Captura claro/escuro e axe diagnóstico, 92 capturas planejadas. O rascunho do convite é determinístico e privado, sem crédito ou compra; nenhuma escrita em dados reais.

O relógio do navegador é fixado e as animações reduzidas. O servidor ainda usa o relógio real, e o tema escuro combina media query e classe dark existente, não uma preferência nova. Não confundir captura de página inicial do estúdio com todas as etapas; nem 23 rotas com cobertura integral das 86 páginas. A referência original de 70 PNGs de convites não é substituída ou ampliada pelo comparador; nomes dos novos arquivos são distintos.

Aprovar o CI, revisar as imagens e arquivar evidências antes de declarar esta cobertura concluída. Falta a matriz completa modelo × efeito × abertura × viewport × tema exigida pelo plano, além das rotas não contempladas. Nenhum comportamento de produto foi alterado.
