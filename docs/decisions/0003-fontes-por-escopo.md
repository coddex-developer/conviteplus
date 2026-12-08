# ADR 0003 — Fontes da aplicação e fontes do convite

## Contexto

O layout raiz carregava oito famílias, incluindo fontes escolhidas somente pelos organizadores para seus convites. A etapa 1 exige uma fonte de interface, uma de títulos e carregamento das fontes de personalização apenas nos componentes que as usam. O contrato de preservação proíbe substituir famílias, pesos ou opções de convites publicados.

## Decisão

Outfit continua sendo a fonte de interface e Montserrat a fonte de títulos. Geist Mono permanece disponível para códigos e identificadores técnicos; não é uma segunda fonte de interface. O layout raiz importa somente essas três famílias.

`lib/invitation-fonts.ts` define uma única instância de Playfair Display, Cormorant Garamond, Dancing Script, Lora e Geist. Preserva os nomes das variáveis CSS, os subconjuntos e os pesos anteriores. Todas usam `display: swap`. Conforme a documentação de `next/font` da versão instalada, o carregamento e o preload são vinculados aos componentes/rotas que importam as definições, em vez de ficarem no layout raiz.

As variáveis são aplicadas aos elementos já existentes do renderer, da resposta RSVP e do seletor de fontes do estúdio. O popup do seletor recebe as mesmas variáveis porque o portal não herda o DOM do acionador. Não foi acrescentado um wrapper ao convite. Fontes do aplicativo que podem ser escolhidas em um design continuam disponíveis.

## Alternativas e consequências

Manter todas as fontes na raiz conservaria downloads desnecessários em páginas comuns. Substituir famílias por fontes de sistema diminuiria esse custo, mas alteraria os convites. Carregar fontes por script após a hidratação acrescentaria uma troca visual evitável. A definição compartilhada e o escopo do componente resolvem o carregamento sem essas alterações.

`tests/browser/invitation-font-scope.spec.ts` verifica que uma página comum não registra as famílias exclusivas de convite e que um convite personalizado continua carregando as fontes salvas tanto no título quanto na resposta. A comparação visual estrita de 70 capturas continua obrigatória, contra o arquivo histórico imutável. Nenhum resultado do teste de fontes substitui esse gate de pixels.

Reversão: restaurar as definições e classes no layout raiz e retirar os imports locais, sem alterar o schema, os dados ou as famílias dos convites.
