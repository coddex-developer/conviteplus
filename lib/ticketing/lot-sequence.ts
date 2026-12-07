import type {ClientSession,Types} from "mongoose";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import {sequenceOpen,type SequenceLot} from "./lot-sequence-rules";
export async function lotSequenceAllows(lotId:Types.ObjectId,eventId:Types.ObjectId,organizationId:Types.ObjectId,now:Date,session:ClientSession){
 const rows=await EventTicketLotDB.find({eventId,organizationId}).select("_id predecessorLotId status endsAt allocated capacity").limit(101).session(session).lean<SequenceLot[]>();
 if(rows.length>100)return false;
 const byId=new Map(rows.map(row=>[String(row._id),row] as const));const lot=byId.get(String(lotId));
 return Boolean(lot&&sequenceOpen(lot,byId,now));
}
