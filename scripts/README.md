# Migração de identidades

Requer MongoDB com transações para gravar os vínculos. Antes da aplicação, faça e
teste um backup. Rode primeiro em um banco isolado de homologação e confira as
contagens de eventos, confirmações e pedidos.

Com `MONGODB_URI` fornecida ao processo, a prévia consulta o banco explicitamente
selecionado.

```text
node scripts/migrate-identities.mjs --database <banco> --file <mapeamento.json>
```

O arquivo é opcional. Sem ele, a prévia apresenta o inventário de registros e índices. Com
ele, o script também confere os vínculos informados.

```json
{
  "actorId": "507f1f77bcf86cd799439011",
  "reason": "Chamado interno 123",
  "eventOwners": [
    {
      "eventId": "507f1f77bcf86cd799439012",
      "organizationId": "507f1f77bcf86cd799439013"
    }
  ],
  "guestLinks": [
    {
      "collection": "rsvp",
      "rowId": "507f1f77bcf86cd799439014",
      "accountId": "507f1f77bcf86cd799439015"
    }
  ]
}
```

Use os IDs confirmados, com um administrador ativo, uma organização ativa e
uma conta de convidado com e-mail verificado. A sessão administrativa atual
informa o identificador em `actorId`. Para pedidos de participação, use
`participation`. Cada execução aceita até 100 eventos e 100 vínculos. Use uma
referência de atendimento no motivo, sem dados pessoais. Mantenha o mapeamento
fora do repositório.

`--apply` cria os índices parciais e grava o mapeamento em uma transação. Um
vínculo que já aponta para o mesmo titular é ignorado. Vínculos conflitantes
interrompem o processamento. O comando preserva IDs e datas originais. A
auditoria registra as atribuições efetivas.

Planeje uma janela sem versões antigas gravando para usar
`--apply --replace-legacy-indexes`. Essa opção libera múltiplos registros sem
telefone ou conta por evento. O comando só retira os índices legados que
reconhece depois de criar todos os substitutos. Isso inclui os índices únicos
de evento e telefone criados pelas primeiras versões, com ou sem a opção
esparsa. A criação dos índices ocorre
fora da transação de vínculos e pode ser repetida. Revalide a criação e as
contagens em homologação antes da implantação.

Os logins de organizador usam código no e-mail cadastrado pelo administrador.
O provisionamento e a suspensão estão nas APIs administrativas. A troca de
formato invalida as sessões existentes e exige novo login.

Os testes locais podem ser executados com `node --test tests/identity-tenancy.test.mjs`.
Eles usam dados em memória para verificar isolamento e reexecução da migração.
