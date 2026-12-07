import {ticketQuantity} from "./order-seats";
export type CartLine={lotId:string;quantity:number;expectedPriceCents:number};
export function parseCartLines(value:unknown):CartLine[]|null{
 if(!Array.isArray(value)||value.length<1||value.length>10)return null;
 const lines:CartLine[]=[];let quantity=0,total=0;const ids=new Set<string>();
 for(const row of value){if(!row||typeof row!=="object"||Array.isArray(row)||Object.keys(row).some(k=>!["lotId","quantity","expectedPriceCents"].includes(k))||typeof row.lotId!=="string"||!/^[a-f0-9]{24}$/i.test(row.lotId)||!ticketQuantity(row.quantity)||!Number.isSafeInteger(row.expectedPriceCents)||row.expectedPriceCents<0||row.expectedPriceCents>99999999)return null;const lotId=row.lotId.toLowerCase();if(ids.has(lotId))return null;ids.add(lotId);quantity+=row.quantity;total+=row.quantity*row.expectedPriceCents;if(quantity>10||total>99999999)return null;lines.push({lotId,quantity:row.quantity,expectedPriceCents:row.expectedPriceCents});}
 return lines.sort((a,b)=>a.lotId.localeCompare(b.lotId));
}
