export type SequenceLot={_id:unknown;predecessorLotId?:unknown;status:string;endsAt:Date|string;allocated?:number;capacity:number};
export function sequenceOpen(lot:SequenceLot,byId:Map<string,SequenceLot>,now:Date):boolean{
 const seen=new Set<string>([String(lot._id)]);
 let previous=lot.predecessorLotId;
 while(previous){
  const key=String(previous);if(seen.has(key)||seen.size>100)return false;seen.add(key);
  const row=byId.get(key);if(!row)return false;
  if(row.status!=="closed"&&new Date(row.endsAt)>now&&(row.allocated??0)<row.capacity)return false;
  previous=row.predecessorLotId;
 }
 return true;
}
