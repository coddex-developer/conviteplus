// Pure navigation contract used by the organizer's server capability adapter.
// Capabilities must be supplied by server-side authorization; hiding a link
// never authorizes or revokes access to its destination.
export const eventDestinations = Object.freeze([
 {id:"overview",suffix:"",group:"overview",label:"Visão geral",mode:"both"},
 {id:"report",suffix:"relatorio",group:"overview",label:"Relatório",mode:"both",capability:"report"},
 {id:"edit",suffix:"editar",group:"settings",label:"Editar evento",mode:"both",capability:"edit"},
 {id:"studioLegacy",suffix:"personalizar",group:"invitation",label:"Personalizar convite",mode:"rsvp",capability:"edit",legacy:true},
 {id:"preview",suffix:"",group:"invitation",label:"Visualizar convite",mode:"rsvp",capability:"viewPublishedInvitation",publicInvitation:true},
 {id:"guests",suffix:"convidados",group:"guests",label:"Convidados",mode:"rsvp",capability:"guests"},
 {id:"responses",suffix:"confirmacoes",group:"guests",label:"Confirmações",mode:"rsvp",capability:"guests"},
 {id:"gifts",suffix:"presentes",group:"guests",label:"Presentes",mode:"rsvp",capability:"gifts"},
 {id:"print",suffix:"imprimir",group:"guests",label:"Imprimir lista",mode:"rsvp",capability:"print"},
 {id:"emailHistory",suffix:"emails",group:"communication",label:"Histórico de e-mails",mode:"both",capability:"communication"},
 {id:"broadcast",suffix:"aviso",group:"communication",label:"Enviar aviso",mode:"both",capability:"broadcast"},
 {id:"templates",suffix:"modelos",group:"communication",label:"Modelos de mensagem",mode:"rsvp",capability:"templates"},
 {id:"sales",suffix:"ingressos",group:"sales",label:"Vendas",mode:"ticket",capability:"manageTickets"},
 {id:"participants",suffix:"ingressos/participantes",group:"participants",label:"Participantes",mode:"ticket",capability:"manageTickets"},
 {id:"gate",suffix:"portaria",group:"gate",label:"Portaria",mode:"ticket",capability:"checkIn"},
].map(Object.freeze));

export function eventDestinationHref(eventId,destinationId){
 if(typeof eventId!=="string"||!/^[a-f0-9]{24}$/i.test(eventId))return null;
 const destination=eventDestinations.find(item=>item.id===destinationId);
 if(!destination)return null;
 if(destination.publicInvitation)return "/convite/"+encodeURIComponent(eventId);
 return "/organizador/eventos/"+encodeURIComponent(eventId)+(destination.suffix?"/"+destination.suffix:"");
}

// Conservative candidate: no navigation for unknown modes or an unverified
// event scope. Archived events expose overview and the explicitly authorized
// report. Legacy redirect remains addressable, not a
// duplicate menu item. Flags/ownership stay in the server capability adapter.
/** @param {{eventId?:unknown,mode?:unknown,authorized?:unknown,archived?:boolean,capabilities?:Record<string,unknown>}} options */
export function candidateEventNavigation({eventId,mode,authorized=false,archived=false,capabilities={}}={}){
 if(authorized!==true||!eventDestinationHref(eventId,"overview")||!["rsvp","ticket"].includes(mode))return [];
 return eventDestinations.filter(item=>
  !item.legacy && (item.mode==="both"||item.mode===mode) &&
  (!archived||item.id==="overview"||item.id==="report") &&
  (!item.capability||Object.hasOwn(capabilities,item.capability)&&capabilities[item.capability]===true)
 ).flatMap(item=>{
  const href=eventDestinationHref(eventId,item.id);
  return href?[{id:item.id,group:item.group,label:item.label,href}]:[];
 });
}
