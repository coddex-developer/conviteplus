# Imagens, propriedade e XSS

## Comportamento entregue

Os três endpoints existentes de imagem recebem multipart autenticado e da mesma origem. A assinatura do Cloudinary e sua API key deixam de ser entregues ao navegador. O cliente continua aceitando arquivos JPG, PNG e WebP de até 5 MiB; quando o original excede 4 MiB, ele prepara WebP de até 4 MiB, mantendo proporção e transparência. O servidor limita a requisição inteira a 4 MiB + 64 KiB e o arquivo a 4 MiB. Isso funciona no limite padrão de entrada da Vercel, sem ativar a opção de payload ampliado.

O servidor confere MIME e assinatura binária, decodifica pixels com Sharp, rejeita arquivos truncados, animação e mais de 24 milhões de pixels, aplica orientação antes de retirar EXIF/ICC e recodifica somente JPEG/PNG/WebP. A dimensão final é limitada a 4096 px por lado, sem ampliar imagens pequenas, e o processamento possui timeout de dez segundos. JPG, PNG e WebP preservam seu formato quando chegam dentro do limite. Os limites de bytes são conferidos novamente após a recodificação. Imagens já publicadas não são reprocessadas.

Fotos de perfil e logo administrativa passam pelo mesmo decodificador; os limites específicos dessas funções permanecem. As chamadas de upload e exclusão usam host fixo do provedor, timeout e `redirect: error`. O retorno do provedor precisa corresponder exatamente à conta, pasta, ID, tipo, formato, tamanho e URL esperados. Respostas brutas e segredos não entram em mensagens ou logs.

As cinco assinaturas de upload/exclusão usam SHA-256 sobre os parâmetros ordenados concatenados ao segredo. A [documentação oficial de autenticação do Cloudinary](https://cloudinary.com/documentation/authentication_signatures) confirma que a API REST aceita SHA-256 por padrão. Os parâmetros enviados permanecem os mesmos; `signature_algorithm` é configuração do SDK e não é acrescentado ao formulário REST. Não há mudança de credenciais nem de imagens já armazenadas.

## Propriedade e exclusão

Uploads novos recebem pasta `conviteplus/events/{organization|admin}/{id}/{cover|rich-text}/{uuid}`. `ManagedImageDB` registra proprietário, URL canônica, bytes, estado e referências a eventos. A aplicação só retorna a URL após gravar esse recibo.

As transações de criação, edição pelo estúdio, alteração de evento e publicação de capa de ingresso associam os recibos ao evento. A associação exige proprietário compatível ou uma referência já pertencente àquele evento, além do estado ativo. URLs alteradas, transformações de uma URL com recibo, recibos ausentes e ativos em exclusão são recusados. A gravação do evento e suas referências fazem parte da mesma transação: uma falha de auditoria ou de regra de negócio reverte ambas.

A coleta de candidatos usa `URL.hostname` igual a `res.cloudinary.com`, incluindo a normalização de caixa do parser. Nomes do provedor inseridos no caminho, em credenciais ou como prefixo de outro domínio não são classificados como ativos gerenciados. A validação de capas/documentos continua recusando esses endereços; variantes codificadas, transformadas, HTTP ou com credenciais no host verdadeiro continuam sujeitas à validação estrita do recibo.

A exclusão física de uma capa só começa após o commit de exclusão dos eventos. Ela exige prova de referência no recibo, confirmação de que os eventos desapareceram, ausência de outras referências no recibo e ausência de capa/presente ainda usando a URL. A transição atômica para `deleting` impede novas associações durante a chamada ao provedor. Uma falha de limpeza mantém o ativo e um recibo ativo para nova tentativa; não informa que o evento continua existindo depois de seu commit. A falha emite apenas uma categoria fixa.

URLs históricas sem recibo não autorizam exclusão física no Cloudinary. Esses ativos permanecem disponíveis para convites antigos e podem ser avaliados por um processo posterior de reconciliação com prova de propriedade. Não se infere que uma pasta pública ou um UUID é prova de autorização. Recibos não usam TTL destrutivo. Ativos órfãos de uploads nunca associados, imagens ricas e arquivos históricos exigem reconciliação antes de eventual remoção; esta entrega não apaga arquivos sem prova de ausência de referências.

A exclusão administrativa em lote passa a aplicar o mesmo bloqueio de eventos com ingressos que já existia na exclusão individual e do organizador, preservando o histórico financeiro.

## URLs e conteúdo rico

Capas novas aceitam uploads Cloudinary de imagem raster e o host já usado pelo catálogo (`images.unsplash.com`), além dos recursos locais existentes. URLs externas históricas continuam aceitas quando o valor é mantido em uma edição. A aplicação não busca URLs arbitrárias no servidor. A interface de URL indica os hosts suportados e oferece importação do dispositivo.

O documento rico continua usando schema estrutural e allowlist de tags/atributos. Links não aceitam protocolos executáveis, credenciais ou caracteres de controle. Imagens rejeitam SVG/HTML, query/hash, caminhos codificados e transformações explícitas para formatos ativos ou fetch remoto; transformações raster usuais continuam permitidas. Texto, legendas e atributos são escapados na geração do HTML. As extensões do editor e os layouts de convites são preservados.

## Evidência reproduzível

- `node node_modules/vitest/vitest.mjs run tests/security-images.test.mjs tests/organizer-api-contract.test.mjs tests/rich-text.test.mjs`: ataques por MIME, cabeçalho falso, truncamento, bombas de pixels, metadados privados, dados anexados, resposta de provedor trocada, propriedade entre organizações, referência compartilhada, corrida com exclusão e atributos hostis. O provedor é simulado e nenhuma mídia é enviada a uma conta real.
- A correção de assinaturas/host foi validada por 20 testes dirigidos em `security-images`, `security-headers-upload`, `global-branding` e `shared-profile-picture`, incluindo os cinco tipos de requisição assinada e os guardas de propriedade.
- `tests/integration/image-ownership.mongo.mjs`: replica set descartável, seis associações concorrentes sem duplicatas, recusa de outra organização, rollback de evento/recibo e bloqueio de associação durante exclusão. Executado pelo workflow de integração.
- `tests/security-headers-upload.test.mjs`: parâmetros assinados e vínculo exato do retorno do provedor.

A homologação de credenciais e do armazenamento Cloudinary de um ambiente implantado deve usar uma conta isolada. Os testes comprovam os controles locais e contratos; não comprovam uma chamada a um serviço externo que não foi executada.

## Referências de implementação

- Sharp: [constructor e limite de pixels](https://sharp.pixelplumbing.com/api-constructor/), [metadados de saída e remoção por padrão](https://sharp.pixelplumbing.com/api-output/).
- Cloudinary: [upload via servidor Node](https://cloudinary.com/documentation/node_image_and_video_upload), [parâmetros de upload e sobrescrita](https://cloudinary.com/documentation/upload_parameters).
- Vercel: [limite padrão de payload e alternativa opt-in](https://vercel.com/docs/errors/function_payload_too_large).
