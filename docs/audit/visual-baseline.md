# Baseline visual — convites publicados

Este incremento prepara evidência inicial em ambiente descartável, sem expor rota de teste na aplicação nem escrever em produção.

- 26 modelos atuais + 3 IDs legados + 2 personalizações com abertura (envelope e magia).
- Chromium desktop 1440×900 e WebKit no perfil iPhone 13. Redução de movimento, fontes locais do build, imagens do catálogo.
- Dois estados de acesso: RSVP encerrado e evento despublicado; token inválido retorna 404. Testes passam pela API e página públicas reais.
- Fixture de cores, fontes, recorte, efeitos e abertura, com validação de cores e posição da foto. Não simula disparo dos efeitos de RSVP.
- Captura inicial em PNG e geometria JSON; dark-root sintético verifica o token do convite, não implementa seleção de tema.
- Artefato CI conviteplus-invitation-visual; não contém dados de clientes. O seed exige a base descartável local e a flag isolada. Credenciais de CI são fictícias.

## Critério de aceite ainda não atingido
As imagens precisam ser inspecionadas e aprovadas antes de serem usadas como referência de comparação de pixels. Este incremento não adiciona snapshots dourados nem atualiza imagens automaticamente. O JSON registra overflow existente como diagnóstico, não como teste aprovado de responsividade. Capturas dos painéis, todas as variantes de fotos/paletas, prévia versus publicação, interações RSVP e presentes permanecem abertas. Não avançar no runtime até validar o gate.

Rollback: reverter o incremento de testes e workflow; não há alteração de runtime nem migração de dados.
