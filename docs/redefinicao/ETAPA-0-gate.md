# Etapa 0 — critérios de saída e revisão de evidências

## Evidência positiva
- CI integral 48069399099, commit 31c175a: lint, TypeScript, Vitest, integração MongoDB, build, Playwright, recuperação e comparação da referência aprovados. Migração inicial manteve 145 casos.
- Inventário versionado em docs/telas/inventario.md (86 rotas) e medidas verificadas em docs/audit/baseline-medida.json. O arquivo baseline.json original é histórico parcial, não deve ser sobrescrito.
- O artefato visual fixo permanece em tag audit-visual-reference-2781c3f, sem troca pela imagem candidata.
- O piloto aprovado inclui testes de assinatura de webhook, aprovação duplicada, verificação de pagamentos de pacote/mensalidade e recuperação de cobranças com dependências simuladas. Não equivale a homologação do Mercado Pago. Os commits concorrentes 92abf4c e a7defe7 acrescentaram caracterização do webhook de checkout com doubles isolados; 6e4745b e a3ddd15 reforçaram a comparação visual. O CI do novo conjunto ainda precisa ser aprovado. O número de casos 145 é a referência anterior à ampliação da suíte.

## Defeitos de referência observados
Cinco de seis relatórios axe dos painéis iniciais contêm violações sérias: nome acessível divergente do rótulo visível (admin e organizador desktop/mobile) e contraste de cores (convidado desktop). Todos os seis respeitam largura da janela no cenário capturado. São problemas da linha de base, não aprovações de acessibilidade. Corrigir antes da aceitação da interface na fase correspondente. Não alterar convites publicados para obter resultado artificialmente verde.

## Pendências reais
- CI do novo teste de jornada e dos nove arquivos migrados para importação nativa Vitest ainda precisa passar. A versão anterior da jornada falhou no Origin. O teste usa credenciais sintéticas e não modifica o guard da API.
- Runner Vitest configurado com alias @/. Há suites com mocks legados via transpileModule; a troca do executor não encerra a migração das dependências. Migrar incrementalmente e verificar paridade dos 145 casos.
- Referência visual aprovada cobre 70 capturas, incluindo os 26 modelos e variações selecionadas. Não é o produto cartesiano completo de efeitos e aberturas em ambos os temas. Falta ampliar as capturas das rotas-chave e do estúdio, sem substituir a referência original.
- Medidas de LCP/CLS de três rotas e carga local estão registradas. Falta análise de bundle por rota; WebKit não forneceu CLS. Não extrapolar capacidade de produção.
- Inventário lexical não verifica layouts/componentes filhos; revisão manual de arquitetura, estados e permissões segue necessária.
- Gate permanece aberto: CI do head verde, comportamento preservado, cobertura restante e revisão do proprietário. PR em rascunho, sem merge, sem deploy de produção, sem pagamentos reais.
