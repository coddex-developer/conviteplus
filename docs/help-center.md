# Central de Ajuda

## Rotas
- `/ajuda`: busca, categorias, destaques, resultados paginados e atendimento por perfil.
- `/ajuda/[slug]`: artigo publicado, sumário, artigos relacionados, avaliação voluntária.
- `/admin/documentacao`: edição, prévia, estado, categoria, palavras-chave, destaque, ordenação e indicadores agregados.

## Conteúdo
A base inicial contém 45 artigos. Registros do MongoDB substituem o artigo padrão pelo mesmo slug, inclusive quando arquivados ou em rascunho. Não é necessário popular ou sobrescrever a coleção para atualizar os artigos padrão. Preserve os slugs antigos.

O editor mantém Markdown como fonte de verdade, com barra de formatação e prévia renderizada. Imagens aceitam URLs validadas do Cloudinary e arquivos locais em `/images/help/`; não há upload próprio de imagens nesta entrega. HTML bruto não é executado. Tabelas simples são suportadas fora de blocos de código. A interface administra artigos dentro das categorias predefinidas; não cria categorias arbitrárias. O fluxo existente de auditoria registra alterações, mas não oferece restauração de versões anteriores.

## Indicadores
Votos de utilidade e relatos de falta de conteúdo são voluntários. O armazenamento agrega contadores por artigo ou pelo total de pesquisas sem resposta; não grava o texto da busca ou identificadores do visitante. O limite por destino e global reduz abuso; a sessão do navegador ajuda a evitar repetições acidentais. Os números são contagens de interações, não de visitantes únicos.

## Validação antes da publicação
- Executar `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` e o inventário OpenAPI.
- Em Android, iOS e desktop, conferir filtros, abertura de modal, paginação, retorno de artigos e ausência de rolagem horizontal na página.
- Criar e editar artigo em ambiente de teste, conferir prévia e persistência de títulos, listas, tabelas, links, imagens e avisos; arquivar e conferir que o conteúdo não está acessível publicamente.
- Conferir links de ajuda do Estúdio em nova aba, sem perder a etapa ou rascunho.
- Testar uma avaliação e um relato de falta de conteúdo e verificar contadores administrativos.
- Revisar artigos contra a versão implantada e regras comerciais vigentes; condições de disponibilidade, preços e limites de planos não são fixadas nos textos.
