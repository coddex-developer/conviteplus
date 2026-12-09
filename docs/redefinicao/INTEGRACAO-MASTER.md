# Integração completa na master, com a etapa 6 adiada

Esta composição reúne as mudanças existentes para publicação em produção. O escopo foi ampliado pelo responsável do projeto para incluir todos os PRs, preservando a etapa 6 como trabalho futuro. As restrições de não realizar merge ou deploy nos relatórios anteriores descrevem aquelas entregas de código; esta integração tem autorização específica para publicação.

## Inventário dos PRs

Foram conferidos os 55 PRs existentes e a ancestralidade de seus commits, partindo da `master` `72f3fa00a120d49341ac2e613907062b2eefb6f8`.

| PRs | Destino das mudanças |
| --- | --- |
| #1–10, #12–27 e #33–36 | Trinta PRs já integrados; os respectivos commits de merge são ancestrais da master inicial. |
| #11 | Fechado após consolidação em #10 e #9. Seus nove arquivos foram conferidos; não há funcionalidade única a recuperar. |
| #28–32 | Atualizações de dependências incorporadas em conjunto, preservando versões fixas e as dependências das etapas 0–5. |
| #37 | Editor compacto e proteções contra atualizações redundantes, reconciliados com as correções posteriores do estúdio. |
| #38 | Central do evento com ingressos, compartilhamento, pausa e republicação, reconciliados com os contratos e a segurança das etapas 0–5. |
| #39–47 | Auditoria, design system, pilotos, arquitetura, contratos HTTP e segurança. Todos os heads são ancestrais da integração da etapa 5. |
| #48–54 | Admin, estúdio, organizador, lista de espera, convidado, compra e portaria. Todos os heads são ancestrais da integração da etapa 5. |
| #55 | PR de consolidação para a master, incluindo as correções da composição e a validação conjunta. |

Não foi encontrado PR da etapa 6. Os testes de caracterização, acessibilidade e preservação visual já existentes pertencem à auditoria inicial e aos critérios de aceitação do redesign.

## Reconciliação das mudanças restantes

### Dependências

| Pacote | Versão anterior da integração | Versão consolidada |
| --- | --- | --- |
| Next.js e eslint-config-next | 16.4.6 | 16.5.0 |
| React e React DOM | 19.3.0 | 19.3.1 |
| MongoDB | 7.9.1 | 7.10.0 |
| Tailwind CSS e seu loader Turbopack | 4.3.3 | 4.3.5 |

O loader do Tailwind acompanha a versão do compilador. O Sharp usado diretamente pelo comparador visual permanece fixado em 0.35.5; a dependência própria do Next.js é resolvida separadamente. O lockfile mantém a instalação reproduzível.

### Editor e central de ingressos

O editor combina as ferramentas secundárias em um popup com as proteções de sincronização do PR #37, conservando as correções de acessibilidade e de atualização do estúdio da etapa 5.

A pausa de publicação da central de ingressos conserva o endereço do evento e os ingressos já emitidos. O bloqueio de novas inscrições e compras é aplicado no servidor. Sua integração preserva a autorização do proprietário, a auditoria e as ofertas reservadas da lista de espera; a portaria continua atendendo os ingressos válidos.

### Auditoria visual

O workflow de reprodução incorpora os dois incrementos finais da branch de auditoria: reprodução da matriz completa, verificação do harness e comparação com a referência histórica imutável. O arquivo de referência não é substituído para aceitar diferenças.

### Compatibilidade e segurança da composição

A validação conjunta encontrou um formato novo de manifest no Next.js 16.5 e alertas de segurança que precisavam ser resolvidos antes do merge. O leitor de bundles passou a interpretar os dados compactados por análise estática, sem executar JavaScript do manifest, e contabiliza as entradas JS/CSS emitidas pelo build.

As assinaturas REST do Cloudinary usam SHA-256, suportado pelo provedor, e a identificação de imagens gerenciadas confere o hostname interpretado pelo parser de URL. A comparação das credenciais administrativas usa buffers fixos com comprimento explícito, preservando os limites do formulário e a comparação exata de Unicode. A prova OAuth antiga, que não tinha consumidor em produção, foi removida; o fluxo durável de uso único com state, PKCE cifrado e revisão do servidor permanece. O worker de QR aceita somente mensagens do seu canal privado e continua validando os limites de cada imagem.

A prévia de recorte do estúdio desenha os pixels da imagem decodificada em canvas, após validar a origem e os formatos JPG, PNG e WebP. Zoom, arraste, teclado, proporções e exportação do recorte permanecem disponíveis; URLs temporárias são liberadas ao fechar ou trocar a imagem.

Essas correções mantêm os gates existentes. A aprovação dos testes locais dirigidos não substitui os checks de segurança, banco de dados, build, navegadores e preservação visual do head publicado.

## Publicação

A composição é validada no PR #55 antes do merge na master. A validação anterior da etapa 5 continua sendo evidência daquele head; a aprovação da versão consolidada depende do CI do novo head, que inclui as dependências e os PRs #37 e #38.

O deploy mantém as configurações existentes da Vercel. O redesign principal não depende de ativar `CP_DESIGN_FOUNDATION_PILOT`, que controla somente uma variante de formulário em Preview.

Pré-requisitos operacionais:

- `SETTINGS_ENCRYPTION_KEY` em Production deve ter pelo menos 32 bytes e ser diferente de `JWT_SECRET`. O responsável confirmou esses requisitos antes da publicação; não houve leitura, registro nem rotação dos valores.
- Administradores precisam fazer novo login e concluir o cadastro ou verificação do autenticador. As chaves existentes devem ser preservadas para leitura das credenciais históricas.
- Rascunhos privados e MFA utilizam transações MongoDB, já previstas pela infraestrutura do aplicativo.
- Não há backfill obrigatório para exibir a nova UI. Os índices adicionais de paginação são não únicos e seguem o procedimento operacional existente.

A publicação não modifica os flags de vendas, credenciais de pagamento, configuração de e-mail ou cron da Vercel. A habilitação financeira continua sujeita aos critérios já existentes no runbook de produção.

## Etapa 6

Continuam para uma entrega posterior os trabalhos específicos de desempenho e acessibilidade previstos na etapa 6, incluindo carga representativa, rede real, observabilidade operacional e homologação em dispositivos e leitores de tela. Eles não bloqueiam a publicação da composição validada das etapas 0–5.
