# Autenticação administrativa e OAuth

## Comportamento implementado

O primeiro login administrativo com a senha correta exige cadastrar um autenticador TOTP. A senha não emite uma sessão administrativa. A interface mostra QR code/chave e dez códigos de recuperação, pede confirmação de que foram guardados e somente habilita o acesso depois de um código válido. O segredo de 160 bits fica cifrado com AES-256-GCM; somente hashes de códigos de recuperação aleatórios de 128 bits ficam no banco. Nenhum segredo, código ou URI de provisionamento é enviado a logs, métricas ou serviços de QR externos.

O desafio dura cinco minutos, é associado ao navegador por cookie HttpOnly, SameSite Strict, Secure em produção, e existe no banco como hash de um token aleatório de 256 bits. Ele tem no máximo cinco tentativas, mais limite durável por administrador e os limites por IP/plataforma e global. A tentativa de senha tem bloqueio progressivo após três falhas, entre 30 segundos e 15 minutos; a chave de IP é derivada por HMAC somente do endereço fornecido pela Vercel. Fora dessa fronteira confiável há um bucket compartilhado, sem confiar em X-Forwarded-For enviado pelo cliente. Respostas de credenciais não distinguem usuário inexistente, senha incorreta e conta desativada.

TOTP usa SHA-1, seis dígitos e passos de 30 segundos, com tolerância de um passo em cada direção. Uma atualização condicional no banco aceita somente passos posteriores ao último aceito. A confirmação do desafio, consumo de TOTP/recuperação, auditoria e emissão da sessão acontecem na mesma transação; concorrência e falha da auditoria não geram sessão parcial. Os vetores SHA-1 da RFC 6238 são testados, inclusive timestamps posteriores a 2038.

Um código de recuperação exige primeiro a senha correta. Seu consumo revoga as sessões anteriores e inicia o cadastro de um novo autenticador e novos códigos. Ele não desativa MFA nem libera acesso com um único fator. Se a tela de recuperação for perdida antes da confirmação, outro código ainda não usado pode iniciar novamente o procedimento. Não existe endpoint de reset por e-mail, perguntas pessoais ou chave de bypass.

## Sessões, reautenticação e implantação

Novas sessões administrativas duram duas horas; organizador e convidado continuam com oito horas. Cookies de papéis diferentes, HttpOnly, sem Domain, Secure em produção, Strict para admin/Lax para os demais, são preservados. O nome do cookie não foi mudado para evitar uma migração simultânea de todos os papéis; o servidor não aceita uma sessão administrativa sem a nova prova MFA. Tokens opacos são armazenados somente como hash, e login gera token novo.

A sessão administrativa contém a versão das credenciais e do autenticador e o instante de autenticação. A troca de senha/usuário/chave no ambiente invalida a versão anterior. A suspensão da conta, revogação de sessões e recuperação MFA são conferidas no servidor. `getFreshAdminSession` limita alterações críticas à autenticação MFA concluída nos últimos 15 minutos; consultas preservam o prazo normal. O log administrativo registra `session.login`, `admin.mfa.enroll` e `admin.mfa.recovery`, sem códigos ou identidade de dispositivo. A interface administrativa de auditoria é o canal de aviso; o login configurado não é presumido como um e-mail verificado.

**Pré-requisito de implantação:** `SETTINGS_ENCRYPTION_KEY` precisa ter pelo menos 32 bytes e ser diferente de `JWT_SECRET`. Todas as novas gravações de segredos administrativos usam o formato `v2` com essa chave independente; MFA nunca usa a chave de sessão. Chave ausente/fraca/reutilizada impede autenticação e novas gravações de segredos com erro de configuração. Preparar e guardar a chave no gerenciador de segredos antes de disponibilizar este código. A implantação requer novo login dos administradores existentes; organizadores e convidados não são desconectados. Não houve alteração em credenciais, contas ou banco de produção nesta entrega.

## Recuperação operacional e rotação

Guarde códigos de recuperação em um cofre separado do autenticador. Para substituir o aparelho, entre com senha e um código ainda não consumido, cadastre o novo aparelho e substitua os códigos guardados. A equipe operacional deve confirmar a identidade e registrar a intervenção fora do aplicativo quando senha, aparelho e todos os códigos forem perdidos. Não há um script destrutivo automático nem bypass por variável de ambiente. A recuperação excepcional deve ocorrer com acesso administrativo ao banco, aprovação do proprietário, revogação de todas as sessões e desafios do usuário e novo cadastro, preservando a trilha de auditoria.

Não troque a chave de criptografia sem recifrar e validar os segredos existentes; isso também afeta as configurações já cifradas com a mesma chave. A leitura dos registros legados `v1` permanece compatível e depende do `JWT_SECRET` antigo. Antes de rotacionar esse segredo, inventarie os registros `v1`, decifre-os com a chave antiga e recifre-os em `v2` com a chave independente, sem registrar conteúdo em logs. Valide a leitura de todos os registros migrados e preserve uma cópia de restauração protegida antes de remover a chave anterior. O runbook da implantação deve testar o backup, a migração e a restauração em banco isolado. Estes passos operacionais não foram executados em produção.

## Google OAuth

O fluxo conserva PKCE S256 e agora valida o state aleatório contra o cookie do navegador **antes** de consumir o registro durável de uso único. State sem cookie, cookie divergente, parâmetros duplicados e repetição do callback são recusados. O cookie não substitui um fluxo inexistente; o banco não substitui a posse do cookie. O início redireciona para a origem canônica antes de criar o fluxo, para o cookie e callback pertencerem à mesma origem. O servidor usa o verificador cifrado, o destino, o modo e a sessão de vinculação do registro, não os valores de cookies legados. Valida também expiração, emissor, audiência e e-mail verificado da identidade. Chamadas de token/tokeninfo têm timeout e recusam redirects.

A vinculação automática por e-mail exige Gmail ou `hd` correspondente ao domínio do endereço. Para caixas postais externas, `email_verified=true` do Google não prova a posse atual: o usuário entra por código de e-mail e pode vincular o Google explicitamente à conta que já verificou esse mesmo endereço. Uma conta anteriormente vinculada continua identificada por `sub`, sem trocar seu e-mail por um novo endereço apresentado pelo token. Há testes dos dois endpoints contra tomada de conta por uma identidade Google sem autoridade sobre a caixa postal. Ver [verificação de ID tokens do Google](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

## Evidência reproduzível

- `node --test tests/security-admin-mfa.test.mjs`: vetores TOTP, janela, códigos de recuperação, chave independente, bloqueio progressivo e binding/replay OAuth.
- `TICKETING_CI_MONGO_URI=... node --test tests/integration/admin-mfa.mongo.mjs`: exige replica set local descartável; verifica login real, criptografia, falta de cookie, confirmação dos códigos, concorrência, expiração, tentativas, recuperação, invalidação, reautenticação, suspensão e rollback da auditoria.
- Testes de sessão/OTP existentes mantêm cookies, escopo por papel, logout e falha SMTP sanitizada. Nenhum teste envia e-mail ou usa credenciais externas.

Referências primárias: [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238), [OWASP MFA](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html), [Google OAuth para aplicações web](https://developers.google.com/identity/protocols/oauth2/web-server), documentação de cookies e Route Handlers instalada em `next/dist/docs` nesta versão do projeto.
