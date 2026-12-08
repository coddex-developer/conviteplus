import { ticketValue } from "@/lib/ticketing/settings";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import {marketplaceSettings} from "./marketplace";
export async function ticketIndexV2Ready(){
 const settings=await marketplaceSettings();if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_MULTI_TEST_ENABLED":"TICKETING_MULTI_ENABLED"))!=="true")return false;
 try{
  const [tickets,orders]=await Promise.all([EventTicketDB.collection.indexes(),EventTicketOrderDB.collection.indexes()]);
  const legacy=(i:{key:Record<string,unknown>;unique?:boolean;partialFilterExpression?:unknown})=>i.unique===true&&Object.keys(i.key).length===2&&i.key.eventId===1&&i.key.accountId===1&&!i.partialFilterExpression;
  return !tickets.some(legacy)&&!orders.some(legacy)&&tickets.some(i=>i.name==="free_ticket_per_account"&&i.unique)&&tickets.some(i=>i.name==="ticket_order_seat"&&i.unique)&&orders.some(i=>i.name==="one_active_ticket_order"&&i.unique);
 }catch{return false;}
}
