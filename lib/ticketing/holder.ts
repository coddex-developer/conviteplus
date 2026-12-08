export function holderFilter(accountId:unknown){return {$or:[{holderAccountId:accountId},{holderAccountId:null,accountId}]};}
export function currentHolder(ticket:{holderAccountId?:unknown;accountId:unknown}){return ticket.holderAccountId??ticket.accountId;}
