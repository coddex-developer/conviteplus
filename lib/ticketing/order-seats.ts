export const MAX_TICKETS_PER_ORDER=10;
export function ticketQuantity(value:unknown):number|null{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=MAX_TICKETS_PER_ORDER?value:null;}
export function ticketTotal(unit:number,quantity:number):number|null{const q=ticketQuantity(quantity);const total=unit*quantity;return q&&Number.isSafeInteger(unit)&&unit>0&&Number.isSafeInteger(total)&&total<=99999999?total:null;}
export function orderSeatIds(order:{ticketId:unknown;ticketIds?:unknown[];quantity?:number}):unknown[]{
 const q=order.quantity??1;
 const ids=order.ticketIds?.length?order.ticketIds:[order.ticketId];
 if(!ticketQuantity(q)||ids.length!==q||new Set(ids.map(String)).size!==q||!ids.every(Boolean)||String(ids[0])!==String(order.ticketId))throw new Error("Invalid order seats");
 return ids;
}

type StoredLine={lotId:unknown;ticketIds:unknown[];quantity:number;unitPriceCents:number;listPriceCents:number};
export type GroupedOrder=Parameters<typeof orderSeatIds>[0]&{lotId:unknown;lineItems?:StoredLine[];grossCents?:number};
/** Legacy orders contain one lot. New orders contain an immutable partition of exactly the reserved ticket IDs. */
export function orderSeatGroups(order:GroupedOrder){
 const ids=orderSeatIds(order);
 if(!order.lineItems?.length){if(!order.lotId)throw Error("Missing legacy lot");return [{lotId:order.lotId,ticketIds:ids,quantity:ids.length}];}
 const lines=order.lineItems;
 if(lines.length>10||new Set(lines.map(row=>String(row.lotId))).size!==lines.length||String(lines[0].lotId)!==String(order.lotId))throw Error("Invalid order lots");
 const seats=lines.flatMap(row=>row.ticketIds??[]).map(String);
 if(seats.length!==ids.length||new Set(seats).size!==ids.length||ids.some(id=>!seats.includes(String(id))))throw Error("Invalid seat partition");
 let gross=0;
 for(const row of lines){if(!row.lotId||!ticketQuantity(row.quantity)||row.quantity!==row.ticketIds.length||!Number.isSafeInteger(row.unitPriceCents)||!Number.isSafeInteger(row.listPriceCents)||row.unitPriceCents<0||row.listPriceCents<row.unitPriceCents||row.listPriceCents>99999999||(row.listPriceCents>0&&row.unitPriceCents===0))throw Error("Invalid line");gross+=row.quantity*row.unitPriceCents;}
 if(gross!==order.grossCents||gross<1||gross>99999999)throw Error("Invalid order total");
 return lines.map(row=>({lotId:row.lotId,ticketIds:row.ticketIds,quantity:row.quantity}));
}
export function orderSeatSelector(order:GroupedOrder){return {$or:orderSeatGroups(order).map(row=>({lotId:row.lotId,_id:{$in:row.ticketIds}}))};}
