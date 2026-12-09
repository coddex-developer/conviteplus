# Entrega de notificações: preferências, Web Push e resumos por e-mail

A central mantém o histórico dentro do ConvitePlus. Os canais externos são opcionais e começam **desativados**. As preferências são gravadas no Mongo por conta e perfil; no organizador também incluem a organização. Categorias, agrupamento e intervalo de silêncio sobrevivem a recargas e à troca de dispositivo.

## Ativação e configuração

Para Web Push funcionar, a implantação precisa de Mongo disponível, uma origem pública HTTPS confiável e `SETTINGS_ENCRYPTION_KEY` estável com pelo menos 32 bytes, diferente de `JWT_SECRET`. Essas configurações já são usadas pelas integrações administrativas do sistema.

1. O usuário abre as preferências da central e escolhe ativar notificações neste navegador.
2. O navegador pede permissão em resposta ao clique. A aplicação não pede permissão ao carregar a página.
3. O cliente chama `POST /api/notification-center/push?role=...` com `{ "action": "prepare" }`. Na primeira ativação, o servidor cria um par VAPID e guarda a chave privada cifrada; chamadas seguintes reutilizam o mesmo par. GET nunca cria chaves nem inscrições.
4. O navegador registra `/notification-sw.js`, cria uma inscrição com `userVisibleOnly: true` e envia o endpoint e as chaves ao servidor autenticado.
5. O servidor valida o serviço de push, cifra a inscrição e ativa o canal desse perfil. Nenhuma mensagem de teste é disparada.

Não é necessário criar projeto Firebase ou conta em um provedor de notificações. A biblioteca `web-push` usa os serviços nativos dos navegadores. Se a configuração necessária estiver ausente ou uma chave persistida não puder ser decifrada, o canal aparece indisponível.

É possível administrar VAPID externamente usando `WEB_PUSH_VAPID_PUBLIC_KEY` e `WEB_PUSH_VAPID_PRIVATE_KEY`, sempre em conjunto. `WEB_PUSH_VAPID_SUBJECT` aceita uma origem HTTPS ou contato `mailto:` válido; o padrão é a origem pública configurada no servidor. Não troque essas chaves depois de obter inscrições sem planejar a reinscrição dos dispositivos. Também mantenha a chave de criptografia: trocá-la sem migrar os registros torna as inscrições e a chave privada existentes ilegíveis.

Resumos por e-mail exigem SMTP habilitado e configurado nas integrações e um endereço verificado na conta. O consentimento é específico para esses resumos. Os e-mails de segurança, recibos e demais fluxos já existentes conservam suas regras próprias. Um login administrativo que não tenha endereço verificado não é apresentado como destinatário de resumo.

## Contrato HTTP

Todas as rotas de preferências e dispositivos exigem sessão do perfil solicitado na query `role=admin|organizer|guest`. Escritas exigem origem correspondente, JSON limitado e passam por rate limit. As respostas são privadas e não armazenáveis.

| Rota | Método | Função |
| --- | --- | --- |
| `/api/notification-center/preferences?role=...` | GET | Retorna `preferences` e disponibilidade dos canais em `delivery` |
| Mesma rota | PATCH | Salva objeto completo de preferências, validando horários e fuso IANA |
| `/api/notification-center/push?role=...` | GET | Retorna `{available, publicKey, deviceCount}` sem modificar estado |
| Mesma rota | POST | `{action:"prepare"}` prepara VAPID; `{subscription,deviceName?}` inscreve o navegador |
| Mesma rota | DELETE | `{endpoint}` remove somente a inscrição do perfil autenticado e retorna `{removed,status}` |
| `/api/cron/notification-delivery` | GET | Processa entregas pendentes, protegido por `Authorization: Bearer <CRON_SECRET>` |

Preferências iniciais:

```json
{
  "channels": { "push": false, "email": false },
  "categories": { "requests": true, "activity": true, "billing": true, "support": true },
  "quietHours": { "enabled": false, "start": "22:00", "end": "08:00", "timeZone": "America/Sao_Paulo" },
  "groupByEvent": true
}
```

O intervalo inclui o início e exclui o final. Suporta virada de dia e transições de horário de verão pelo fuso IANA salvo. Início igual ao final é recusado quando o silêncio está ativo. O silêncio pausa os canais externos; o histórico continua disponível na central.

## Entrega, recuperação e periodicidade

Gravações de RSVP, reservas de presente, pedidos de participação, decisões e mensagens de suporte agendam uma verificação `after()` após a resposta da operação. O escopo direciona a verificação aos responsáveis pelo evento ou à conta destinatária. O flush existente de automações também verifica as atualizações da central, cobrindo os avisos de cobrança. As transações precisam estar confirmadas antes da leitura da fila.

Há dois caminhos de recuperação autenticados:

- O cron existente `/api/cron/notifications` permanece em sua agenda anterior e inclui o novo dispatcher.
- `/api/cron/notification-delivery` foi adicionado com agenda diária **12:00 UTC / 09:00 de São Paulo**. Essa execução fica fora do silêncio inicial de 22:00–08:00.

**A agenda diária não promete entrega no minuto em que termina o silêncio.** Sem atividade posterior, a recuperação depende da próxima execução elegível. Fusos ou intervalos personalizados precisam ter uma execução fora do seu silêncio; para liberação pontual, tentativas e maior volume, configure um scheduler compatível para chamar a rota de entrega a cada cinco minutos. Não foi presumido um plano Vercel que aceite cron de minuto. A agenda existente não foi acelerada nem foram contratados serviços externos.

Cada execução trabalha em lotes de até 50 dispositivos e 50 destinatários de e-mail, com prazo de trabalho de 20 segundos entre operações. O estado pendente permanece no banco para o próximo lote. Uma população maior que o lote exige mais execuções; o limite evita prolongar respostas ou ultrapassar indiscriminadamente o tempo da função. Após um envio, há intervalo mínimo de um minuto entre avisos push e de quinze minutos entre resumos por e-mail para a mesma conta/dispositivo.

Durante o silêncio, o cursor de novidades não avança. Depois, um aviso genérico representa as atualizações disponíveis na central. Não é criado um aviso externo para cada linha do histórico: até 50 ocorrências por categoria ativa são examinadas para compor essa indicação, evitando que uma categoria com alto volume oculte as demais. O conteúdo completo e a paginação permanecem na central, sem corte de histórico pelo dispatcher.

## Segurança e semântica de entrega

- Cada envio revalida conta ativa, papel, endereço verificado e, para organizadores, vínculo e organização ativos. O escopo administrativo mantém os eventos legados, conforme o feed.
- Endpoints aceitos usam HTTPS nos serviços de Google, Mozilla, Apple ou Windows. Não são aceitos IPs arbitrários, credenciais na URL, portas alternativas ou redirecionamentos fornecidos pelo usuário.
- O endpoint é globalmente único. Ao inscrever o mesmo navegador em outra conta, o vínculo anterior é substituído. DELETE exige o vínculo atual; o cliente só chama `unsubscribe()` do navegador quando `removed` é verdadeiro, evitando revogar uma conta diferente.
- Endpoints e chaves de inscrição ficam cifrados. As APIs não os listam. O worker exibe apenas “ConvitePlus” e um texto genérico, sem nomes, eventos, valores ou trechos de conversas na tela bloqueada. O clique abre uma das três centrais de mesma origem, que exigem autenticação.
- O worker não intercepta navegação nem mantém cache de páginas privadas. Manifest e ícones reutilizam a marca do aplicativo para permitir instalação, inclusive em dispositivos Apple compatíveis.
- Leases e tokens de posse impedem que dois workers processem o mesmo dispositivo simultaneamente. Recibos únicos por alvo e versão da notificação são gravados antes do transporte e expiram depois de 90 dias. Uma janela de leitura de dez minutos absorve concorrência de commits sem repetir recibos já tentados.
- HTTP 404/410 remove inscrições expiradas. HTTP 429/503 mantém a ocorrência para nova tentativa com espera crescente. Rejeições permanentes de chave ou payload desativam a inscrição. Falha de conexão sem confirmação e confirmação SMTP perdida são tratadas como entrega incerta: o sistema preserva o recibo e não repete automaticamente o conteúdo. Essa escolha evita duplicações, mas não permite garantir entrega exatamente uma vez em caso de falha entre o banco e o serviço externo.
- Exclusão de conta remove preferências, dispositivos, recibos e estados de leitura/arquivo na transação de privacidade. A exportação pessoal inclui essas seções com projeções explícitas e sem chaves, endpoints ou segredos.

## Verificação e compatibilidade

Os testes unitários substituem apenas banco, relógio/ambiente quando necessário e transportes externos; não enviam push nem e-mails. Cobrem autorização dos endpoints, validação de inscrição, geração única de chaves, fuso/silêncio, payload genérico, deduplicação e expiração. O teste de navegador verifica persistência das preferências, isolamento entre contas e ausência de pedido automático de permissão.

Para homologar o transporte real, use uma conta e navegador de teste com consentimento, registre a inscrição, provoque uma atualização do próprio cenário e confira a central. No iPhone/iPad, Web Push exige um aplicativo adicionado à Tela de Início e iOS/iPadOS compatível; uma aba comum pode não disponibilizar a API. A interface também respeita permissão bloqueada e recursos ausentes.

Referências primárias: [guia PWA do Next.js](https://nextjs.org/docs/app/guides/progressive-web-apps), [web-push](https://github.com/web-push-libs/web-push), [Web Push na documentação Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [WebKit: Web Push em iOS/iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
