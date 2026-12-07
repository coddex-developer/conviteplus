export const MAX_TICKETS_PER_ORDER=10;
export function ticketQuantity(value:unknown):number|null{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=MAX_TICKETS_PER_ORDER?value:null;}
export function ticketTotal(unit:number,quantity:number):number|null{const q=ticketQuantity(quantity);const total=unit*quantity;return q&&Number.isSafeInteger(unit)&&unit>0&&Number.isSafeInteger(total)&&total<=99999999?total:null;}
export function orderSeatIds(order:{ticketId:unknown;ticketIds?:unknown[];quantity?:number}):unknown[]{
 const q=order.quantity??1;
 const ids=order.ticketIds?.length?order.ticketIds:[order.ticketId];
 if(!ticketQuantity(q)||ids.length!==q||new Set(ids.map(String)).size!==q||!ids.every(Boolean)||String(ids[0])!==String(order.ticketId))throw new Error("Invalid order seats");
 return ids;
}
