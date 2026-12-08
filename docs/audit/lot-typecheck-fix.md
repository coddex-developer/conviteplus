# Correção do typecheck após gate de lint

Run 48063747608, job 147468243017: ESLint aprovou com 0 erros e 6 avisos. TypeScript falhou em app/api/organizador/eventos/[id]/ticket-lots/route.ts(93,10), TS2790: delete exige propriedade opcional. O lote anterior removeu a propriedade predecessora por delete, apesar de ser obrigatória no tipo do draft.

A correção retoma a desestruturação, utiliza a variável extraída na verificação de igualdade antes da consulta de capacidade e preserva o restante dos campos em values. O predecessor continua imutável e a mesma condição retorna false. Nenhum cast, supressão ou alteração de regra. O novo CI deve confirmar typecheck e integração; o run anterior não chegou a executar estes testes.
