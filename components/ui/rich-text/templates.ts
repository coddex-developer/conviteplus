import type {RichDocument} from "@/lib/rich-text/document";
const p=(text:string)=>({type:"paragraph",content:[{type:"text",text}]});
const h=(text:string)=>({type:"heading",attrs:{level:2},content:[{type:"text",text}]});
export const richTemplates:Record<string,RichDocument>={
 "Casamento":{type:"doc",content:[h("Nosso grande dia"),p("Será uma alegria celebrar este momento com você!"),{type:"infoBlock",content:[p("Cerimônia e recepção: confira os detalhes do convite.")]},p("Esperamos sua confirmação de presença.")]},
 "Aniversário":{type:"doc",content:[h("Vamos comemorar!"),p("Você é nosso convidado para celebrar mais um ano de histórias, música e alegria."),{type:"callout",content:[p("Confirme sua presença para organizarmos tudo com carinho.")]}]},
 "Corporativo":{type:"doc",content:[h("Sobre o evento"),p("Encontro de profissionais para troca de experiências e networking."),{type:"infoBlock",content:[p("Credenciamento, programação e orientações de acesso.")]}]},
 "Formatura":{type:"doc",content:[h("Uma conquista para celebrar"),p("Venha comemorar conosco o encerramento de um ciclo e o início de novas histórias."),{type:"callout",content:[p("Confira as orientações de entrada e traje.")]}]},
};
