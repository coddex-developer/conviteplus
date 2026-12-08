const moneyFormatter=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const dateTimeFormatter=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
const dateFormatter=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"UTC"});
export function formatMoney(cents:number){return Number.isSafeInteger(cents)?moneyFormatter.format(cents/100):"—";}
export function formatDateTime(value:string|Date){
 // Only accept an unambiguous timestamp or Date, never a local time string.
 if(typeof value==="string"&&!/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return "—";
 const date=new Date(value);return Number.isFinite(date.getTime())?dateTimeFormatter.format(date):"—";
}
export function formatDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return "—";
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?dateFormatter.format(date):"—";
}
