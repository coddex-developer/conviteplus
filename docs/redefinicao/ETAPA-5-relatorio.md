# Etapa 5 — experiência por área e jornadas completas

## Resultado

A etapa 5 aplica a fundação das etapas 0–4 às jornadas restantes de admin, organizador, estúdio, convidado, compra e portaria. A base é o commit `8d75aadd2b17feb24df56c78601d3a5aa354ffda`, validado no PR #47. O código e os PRs são entregues para revisão; publicação de código não implica implantação da aplicação.

| Área | Problema anterior | Resultado implementado |
| --- | --- | --- |
| Admin | Pendências espalhadas, filtros perdidos ao voltar e leitura antiga de saúde sem distinção suficiente | Caixa com nove filas acionáveis e consultas limitadas; contexto das listas preservado; dependências de configuração explícitas; saúde separa dados atuais, antigos e indisponíveis |
| Organizador | Busca limitada à página carregada, agenda por criação e preparação sem próximo passo claro | Busca no conjunto armazenado antes da paginação; agenda inicial por data; hub com checklist e próxima ação; relatório de inscrições, respostas e entradas; recebimentos e benefícios explicados |
| Estúdio | Salvar evento publicado aplicava o conteúdo ao vivo; autosave apenas local; ausência de desfazer/refazer | Rascunho privado persistente, versão crescente, salvamento com horário, recuperação local, desfazer/refazer, restauração confirmada e publicação explícita; prévia durante a edição |
| Convidado | Indicadores antes das tarefas, contato opcional interrompendo a entrada e carteira sem prioridade de pagamentos | Próximo evento e pendências primeiro; contato por iniciativa da pessoa; filtros/retorno; pedidos e ofertas com prazo antes dos ingressos agrupados |
| Compra | Caminhos visuais distintos e estados de resultado pouco uniformes | Confirmação comum para gratuito, pago e misto; prevenção de envio duplicado; revisão de preço; retomada do pedido existente; pagamento confirmado exclusivamente pelo servidor |
| Portaria | Resultado curto sem contexto suficiente da entrada, câmera pouco configurável | Titular/lote/número em resposta autorizada; duplicidade com horário e responsável; pausa na incerteza; escolha de câmera, lanterna quando disponível e QR em Worker local |
| Lista de espera | Aviso de disponibilidade sem reserva temporária | Uma vaga reservada para o destinatário, prazo de até 15 minutos limitado pelo evento/lote, aceite atômico, expiração/liberação e próxima pessoa; execução independente do SMTP |

Os mapas de tarefas, conteúdo e composição por família foram registrados antes das mudanças em `ETAPA-5-admin.md`, `ETAPA-5-organizador.md`, `ETAPA-5-convidado-auditoria.md` e `ETAPA-5-estudio.md`. Os detalhes finais de compra/portaria e fila estão em `ETAPA-5-convidado-entrega.md` e `ETAPA-5-lista-espera.md`.

## Decisões de domínio

### Rascunho privado

`InvitationDraftDB` separa a edição do conteúdo público. PUT salva o rascunho sem alterar dados do convite, respostas, presentes ou créditos. PATCH aplica o conteúdo ao evento somente após a decisão de publicar. Uma impressão do conteúdo detecta alterações feitas por outras telas, além da versão do estúdio.

A versão do rascunho não é reciclada depois de descartar ou publicar. Isso impede que uma aba antiga sobrescreva uma edição recriada com o mesmo número. A transação de publicação valida os presentes reservados, atualiza conteúdo/design e consome o rascunho. As rotinas de exclusão e anonimização incluem os novos documentos.

O editor mantém texto e metadados de recuperação diante de conflito ou falha no carregamento inicial. Fotos locais ficam em IndexedDB até o envio explícito. A ausência da foto exige nova seleção, sem transformar um salvamento privado em publicação.

### Duplicação, exportação e mensagens

A duplicação respeita a capacidade permitida, cria somente rascunho e usa recibo idempotente de 30 dias. Preserva apenas os campos autorizados; não copia participantes, ingressos, cobranças, benefícios ou credenciais. Um evento com ingressos começa sem configuração de venda.

O CSV valida autorização e modalidade, protege células contra fórmulas e recusa mais de 10.000 registros antes de gerar um arquivo parcial. Mensagens a inscritos selecionam titulares atuais e contas elegíveis, com deduplicação e revalidação antes da entrega. A validação usa dados sintéticos e não realiza envio ou cobrança real.

### Oferta da fila

Oferta e estoque são reservados na mesma transação. Destinatário, lote, preço, ambiente e prazo são verificados novamente no aceite. Uma oferta válida transfere a reserva para ingresso ou pedido sem contar a vaga duas vezes. Expiração, retirada, privacidade e aceite disputam os mesmos controles de concorrência.

A revisão independente cobriu dois casos adicionais: reabertura do lote anterior depois de uma oferta já reservada e recebimento de ingresso por transferência antes do aceite. A reserva válida mantém seu lote; a pessoa que passou a deter ingresso deixa de ser elegível. Repetições idempotentes continuam retornando a operação original.

O worker existente processa expiração/liberação e avanço da fila separadamente do envio de e-mail. O painel de saúde apresenta esse trabalho separadamente. A configuração operacional permanece nos runbooks; esta entrega não ativa serviços de produção.

## Acessibilidade, linguagem e preservação

As jornadas usam controles compartilhados, estados visíveis, foco após ações e alvos adequados ao celular. Busca, filtros e retorno possuem destinos internos validados. O glossário e a auditoria AST em `docs/glossario-copy.md` verificam a linguagem visível sem restringir nomes técnicos de código e contratos.

O nome acessível do botão de remover filtro inclui o valor visível completo. A falha encontrada pela CI foi reproduzida no componente real, corrigida e coberta sem retirar regras axe.

Modelos, efeitos, aberturas, fontes, opções e renderizadores dos convites permanecem. O CSS histórico conserva seus bytes e ordem. Os limites de componentes continuam em 400 linhas, com as mesmas 13 exceções nominadas; nenhum limite foi aumentado para acomodar a etapa.

## Contratos e validação reproduzível

O conjunto integrado possui **131 arquivos de API, 198 métodos declarados e 100 operações com corpo JSON**. As duas novas rotas são duplicação e exportação; GET/PUT/DELETE do rascunho usam a rota de estúdio já existente. Todos os métodos são inventariados e o OpenAPI completo é reconstruído e comparado pelo gate.

Na integração local, **379 testes nativos em 66 arquivos**, TypeScript e lint passaram. O lint mantém seis avisos históricos de imagens e nenhum erro. O build de produção Turbopack, os limites de componentes, as fronteiras de módulos, os controles e a preservação do CSS também foram verificados.

Os resultados definitivos de CI, o SHA publicado e os links de artefatos são registrados na seção de validação do PR de integração. O gate exige:

1. Testes nativos e transações em MongoDB descartável real, incluindo concorrência, rollback, privacidade, rascunhos, duplicação e ofertas.
2. Dois builds de produção, observação e aplicação da CSP, Chromium e WebKit, jornadas de tarefa e verificações axe.
3. Comparação das **70 imagens históricas**, com zero pixels diferentes, sem trocar referências, máscaras ou tolerâncias.
4. Inventário/OpenAPI, lint/tipos, arquitetura, controles, bundles, segurança de dependências, Gitleaks e CodeQL.

As capturas locais documentadas por família usam componentes reais com dados sintéticos e explicitam quando transporte/navegação são simulados. Complementam a CI com Next e banco; não são apresentadas como pesquisa com participantes ou homologação em hardware.

### Retomada e revisão da integração

O trabalho salvo foi recuperado e comparado com as árvores publicadas das quatro frentes de interface. A revisão independente confirmou a separação entre rascunho e publicação, os retornos internos validados e a preservação dos renderizadores e do CSS dos convites. A agenda inicial é cronológica; a lista geral mantém paginação por identificador. O financeiro continua em Recebimentos, separado do relatório de inscrições, respostas e entradas do evento.

Os testes de navegador foram alinhados aos títulos efetivos do redesign e aos alertas da ação correspondente, distinguindo-os do anunciante de navegação do Next. A jornada de portaria aguarda o retorno de foco antes de preencher o próximo código. Esses ajustes preservam as verificações de resultado, duplicidade, recusa e pausa, sem remover testes, regras de acessibilidade ou a comparação histórica.

A revisão das capturas de produção identificou que o CSS legado sobrepunha a ocultação da prévia no modo de edição móvel. O módulo do estúdio agora garante uma superfície por vez no celular, com estado anunciado pelos botões Editar/Prévia, e mantém as duas superfícies no desktop. O teste existente verifica a ida e a volta entre os modos, a ausência de transbordamento e a acessibilidade de cada superfície nos dois temas. O mesmo módulo corrige o contraste da navegação e o seletor de data inclui o texto visível no nome acessível; o CSS dos convites permanece intacto.

## Organização dos PRs

| PR | Responsabilidade |
| --- | --- |
| [#48](https://github.com/coddex-developer/conviteplus/pull/48) | Admin e correção do nome acessível dos filtros |
| [#49](https://github.com/coddex-developer/conviteplus/pull/49) | Domínio do rascunho privado |
| [#50](https://github.com/coddex-developer/conviteplus/pull/50) | Estúdio, prévia e recuperação |
| [#51](https://github.com/coddex-developer/conviteplus/pull/51) | Domínio de duplicação, CSV e mensagens |
| [#52](https://github.com/coddex-developer/conviteplus/pull/52) | Agenda, hub, relatório e recebimentos do organizador |
| [#53](https://github.com/coddex-developer/conviteplus/pull/53) | Admissão e ofertas reservadas da lista de espera |
| [#54](https://github.com/coddex-developer/conviteplus/pull/54) | Convidado, compra, carteira e portaria |

## Limite com a etapa 6

O próximo trabalho trata de desempenho medido, carga representativa, observabilidade operacional, PWA e homologação em aparelhos reais. Inclui disponibilidade efetiva de câmera/lanterna, leitores de tela e tarefas com pessoas dos perfis correspondentes. Esses resultados não são inferidos de screenshots ou de um navegador automatizado.
