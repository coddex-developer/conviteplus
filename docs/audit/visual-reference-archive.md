# Arquivo durável da referência visual

A referência fixa é o ZIP do artefato 16167356749 (85.181.947 bytes; SHA-256 2408d74e4a206bc866d04d2917abdefcd577ea69c1552b7c7daf1d9323df2167). O workflow dedicado roda somente em push da branch de auditoria e verifica o hash e CRC antes de gravar o ZIP em commit isolado, acessível pela tag audit-visual-reference-2781c3f. O job não faz checkout, não executa código do PR, não usa segredos de produção e não altera branches. Sem force ou substituição automática. O CI principal tenta obter o arquivo pela tag e usa o artefato original como fallback, sempre verificando o hash.

A tag não é uma release ou deploy. Sua criação precisa ser confirmada no GitHub antes de declarar a preservação concluída. Tags podem ser removidas por pessoas autorizadas; recomenda-se proteção e backup independente. O ZIP é sintético, sem dados de clientes. A referência original não é substituída pela candidata.
