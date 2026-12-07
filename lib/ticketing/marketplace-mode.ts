export type TicketMarketplaceMode="test"|"production";
/** Mode is determined by the deployment, never by the browser or credential prefix. */
export function ticketMarketplaceMode(env:NodeJS.ProcessEnv=process.env):TicketMarketplaceMode|null {
 const environment=env.VERCEL_ENV||env.NODE_ENV||"development";
 if(environment==="production")return env.TICKETING_ISOLATED_TEST_DATABASE==="true"?null:"production";
 return env.TICKETING_ISOLATED_TEST_DATABASE==="true"?"test":null;
}
export function matchesTicketLiveMode(mode:TicketMarketplaceMode,value:unknown){return typeof value==="boolean"&&value===(mode==="production");}
export function ticketCheckoutUrl(value:unknown,mode:TicketMarketplaceMode){
 if(typeof value!=="string")return null;
 try{const url=new URL(value);const allowed=mode==="production"?["www.mercadopago.com.br","www.mercadopago.com","www.mercadopago.com.ar"]:["sandbox.mercadopago.com.br","sandbox.mercadopago.com","sandbox.mercadopago.com.ar"];
 return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&allowed.includes(url.hostname)?url.href:null;}catch{return null;}
}
