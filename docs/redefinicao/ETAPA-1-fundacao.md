> Histórico dos incrementos iniciais. O estado atual, incluindo migração completa dos controles, tema compartilhado e CSS modular, está em [ETAPA-1-fechamento.md](./ETAPA-1-fechamento.md). As pendências narradas abaixo registram o momento de cada incremento.

# Etapa 1 — fundação visual isolada (PR dependente da Etapa 0)

Autorização do proprietário para iniciar a próxima etapa. O gate da Etapa 0 segue aberto: não alterar painéis ou convites até revisar os testes em execução. Branch separada, PR em rascunho com base na auditoria. Nenhum merge para master.

## Decisões
- Manter família de marca azul existente; ajustar cores semânticas para contraste. App candidato usa Outfit para interface e Montserrat para títulos, ambos já carregados. Não tocar nas fontes do convite. Remoção de fontes globais será feita apenas após regressão visual.
- CSS module com raiz local data-cp-app-scope=candidate; não usar ainda .app-scope legado pois body:has(.app-scope) afeta portais e pode vazar para convites. Nenhum seletor :root/body, nenhuma alteração a globals.css, InvitationDesign ou componentes publicados. Na futura migração, escopos de preview e portais exigem testes específicos; o candidato não deve conter invite-scope.
- Tokens --app-* com aliases shadcn locais, escalas de espaço 4/8/12/16/24/32/48px, raios 12/16/20px, elevação em três níveis, camadas 20/30/50/60, motion 150/220ms, tipografia 14/16/18px e título responsivo. Breakpoints propostos 640/768/1024/1280px; catálogo usa grid fluido.
- Contraste calculado para 26 pares em cada tema (total 52), incluindo texto, ações, bordas de controles e foco. Não equivale a certificação WCAG de telas completas; estados disabled e demais pares ainda serão revisados.
- Primeiros primitivos candidatos AppButton (cva), AppInput/AppSelect/AppTextarea (label, hint, erro com aria-describedby, alvo 44px), StatusPill com mapa de apresentação separado por domínio e fallback explícito. Estados de evento são mapeamento de apresentação, não schema de negócio.
- /dev/ui: renderização dinâmica, apenas desenvolvimento ou Vercel preview; bloqueio explícito em produção e no build/start local sem preview. Dados de demonstração, nenhuma API financeira ou de evento.
- Tema claro/escuro/sistema do catálogo é local e não persistido nesta entrega; persistência anti-FOUC, portal, alternador nos painéis, catálogo completo, demais primitivos, lint incremental, modularização global e migração de telas ficam para incrementos posteriores. Não usar o candidato dentro do convite.

## Validação
O teste unitário lê tokens realmente definidos no CSS e verifica contraste, e testa fallback de status. CI da branch deve validar typecheck, build, teste focal e browser; ainda sem aprovação registrada. A referência visual anterior continua intacta. Rollback: descartar branch/PR de fundação, sem mudança de dados.

## Incremento 2

CI inicial 48094678773: falha no build de /dev/ui por dados runtime sem Suspense (cacheComponents ativo). A leitura de ambiente/cookie agora está em componente de requisição sob Suspense; o conteúdo do catálogo não deve aparecer em produção. A página pode servir fallback de streaming antes da decisão runtime; ainda falta verificar resposta/404 e ausência do catálogo em produção. Não alterar a configuração global do Next para contornar o erro.

Tema do catálogo persistido em cookie cp_ui_catalog_theme (Path=/dev/ui, SameSite=Lax, Secure em HTTPS), valor validado no servidor e passado como estado inicial. Sem classe em html/body e sem alteração da preferência dos convites. Sistema acompanha media query. A preferência não se estende a outros painéis; o fallback de carregamento é neutro. O primeiro paint do conteúdo usa a preferência do servidor.

AppDialog usa dialog.showModal, camada nativa, foco inicial no Cancelar, Escape, foco devolvido ao acionador, confirmação explícita e conteúdo rolável. Sem portal global; mantém os tokens do escopo original. O callback é síncrono neste protótipo; ações assíncronas reais precisarão de tratamento de erro e pending. Testes de persistência, foco, confirmação e axe preparados em Chromium/WebKit. Ainda não há aprovação CI deste incremento.
