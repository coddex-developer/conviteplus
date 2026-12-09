export function isApprovedCheckIn(ok:boolean,data:unknown):boolean {
 if(!ok||!data||typeof data!=="object")return false;
 const v=data as Record<string,unknown>;
 return v.code==="CHECK_IN_APPROVED"&&typeof v.id==="string"&&/^[a-f0-9]{24}$/i.test(v.id)&&typeof v.checkedInAt==="string"&&Number.isFinite(Date.parse(v.checkedInAt));
}
export function createScanLatch(clearFrames=3){let last:string|null=null,empty=0;return {accept(value:string|null){if(!value){if(++empty>=clearFrames)last=null;return false;}empty=0;if(last===value)return false;last=value;return true;}};}
export function remainingSeconds(expiresAt:number,now=Date.now()){return Number.isFinite(expiresAt)&&Number.isFinite(now)?Math.max(0,Math.ceil((expiresAt-now)/1000)):0;}

export type GateAdmissionDetails = { holderName: string; lotName: string; ticketNumber: number; checkedInAt: string | null; checkedInBy: string | null };
export function readGateAdmission(value: unknown): GateAdmissionDetails | null {
 if(!value||typeof value!=="object")return null;
 const row=value as Record<string,unknown>;
 const name=(v:unknown)=>typeof v==="string"&&v.trim().length>0&&v.length<=150;
 if(!name(row.holderName)||!name(row.lotName)||!Number.isSafeInteger(row.ticketNumber)||(row.ticketNumber as number)<1||(row.ticketNumber as number)>10)return null;
 if(row.checkedInAt!==null&&(typeof row.checkedInAt!=="string"||!Number.isFinite(Date.parse(row.checkedInAt))))return null;
 if(row.checkedInBy!==null&&!name(row.checkedInBy))return null;
 return {holderName:row.holderName as string,lotName:row.lotName as string,ticketNumber:row.ticketNumber as number,checkedInAt:row.checkedInAt as string|null,checkedInBy:row.checkedInBy as string|null};
}
