# Etapa 0 · Proposta para revisão

Base examinada em 8 de dezembro de 2026: `72f3fa00a120d49341ac2e613907062b2eefb6f8`. Primeira entrega da etapa 0. As imagens são estudos estáticos com dados fictícios e ilustração de evento do próprio projeto. As larguras são 390 e 1440 px.

## Início do admin

![Admin no desktop](admin-desktop.png)

![Admin no celular](admin-celular.png)

A home atual concentra faturamento, vendas, integrações, tráfego, SEO e geração de links. Na proposta, uma pendência prioritária leva à fila correspondente. Outras pendências vêm depois. O resumo financeiro ganha um destino próprio para os detalhes, enquanto campanhas e audiência passam para Marketing. O destaque só deve aparecer se houver dados autorizados e atualizados. Quando não houver pendências, exibir “Tudo em dia”. Se a consulta falhar, oferecer uma nova tentativa. A fila agregada e a ordenação por prioridade são propostas a especificar com a operação.

## Evento do organizador

![Evento no desktop](evento-desktop.png)

![Evento no celular](evento-celular.png)

O detalhe atual oferece imprimir, copiar URL, estatísticas, lista e configurações. Para o evento de RSVP publicado, manter data, estado e link no topo. Agrupar respostas, oferecer acesso à lista e mover impressão para a lista. Destinar aparência ao estúdio e envio de avisos à comunicação. Na tela pequena, remover a foto ornamental e empilhar confirmação e gerenciamento. No desktop, a foto é uma referência visual do evento. A página pública continua regida pelo design do organizador.

O piloto mostra um convite publicado. Para rascunhos, a ação proposta é continuar edição. Para ingressos, preservar o encaminhamento do detalhe para a área de ingressos quando as condições atuais se aplicarem. O estúdio atual informa que salvar um evento publicado altera o mesmo link. Antes de autosave, especificar rascunho separado e testar que editar, abandonar e retomar preservam a versão pública até publicar.

## Levantamento inicial

| Entrega | Situação nesta revisão | Evidência |
|---|---|---|
| Inventário inicial | 86 páginas, incluindo 34 no admin e 27 no organizador | [Lista por rota](inventario.md) |
| Base de interface | Parcial. 277 TSX em app e components, 2.936 linhas em globals.css, 10 chamadas a window.confirm. Componentes de UI compartilhados e legados coexistem | components/ui e app/globals.css |
| APIs | 129 route.ts em app/api. Revisão individual de contratos e permissões pendente | app/api |
| Separação de perfis | Layout administrativo verifica sessão admin. A página do organizador busca o evento pelo escopo da organização. Conferência de cada mutação ainda pendente | app/admin/(authenticated)/layout.tsx, lib/organizer-page.ts |
| Estúdio e publicação | Prévia celular/desktop e renderizador compartilhado existentes. Fluxo completo de publicação ainda depende de teste | components/organizer/invitation-studio.tsx |
| Testes automatizados | Workflow de ingressos inclui unitários, Mongo replica set, build e navegador. Duas specs de navegador existentes | .github/workflows/ticketing-validation.yml, tests/browser |
| Pilotos | Quatro composições estáticas para revisão | Imagens acima |
| Homologação | Pendente. Não foram executados aplicativo, suítes, testes assistivos, carga ou pagamentos. Capturas reais, métricas de desempenho e referência visual por modelo continuam pendentes | Etapas abaixo |

## Validação antes do primeiro PR de produto

1. Preparar fixtures de admin, duas organizações e eventos de RSVP e ingressos. Em ambiente descartável, registrar capturas reais nos temas claro e escuro e comparar com as propostas. Incluir convite legado, convite personalizado e efeito em movimento controlado.
2. Validar acesso autorizado e recusa entre organizações nas operações de consultar evento, alterar, publicar, copiar link privado e operar a portaria. Restringir indicadores administrativos aos perfis correspondentes.
3. Testar criar, salvar rascunho, publicar, abrir link e responder RSVP. Verificar custos, estado público e acesso pelo link previamente enviado após editar. Registrar resultados de CI, desempenho e acessibilidade.
4. Com usuários de cada perfil, pedir que encontrem um pagamento em revisão, retomem um rascunho e copiem o link de um evento publicado. Registrar conclusão, hesitações e retornos. A retomada de rascunho requer variante própria.
5. Confirmar hierarquia, navegação e dados disponíveis para cada pendência antes de implementar. Validar telas pequenas, tema escuro, estados vazios, falha de consulta e foco por teclado. Completar decisões de conteúdo para as demais rotas por família.
