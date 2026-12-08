export function isApprovedCheckIn(ok:boolean,data:unknown):boolean {
 if(!ok||!data||typeof data!=="object")return false;
 const v=data as Record<string,unknown>;
 return v.code==="CHECK_IN_APPROVED"&&typeof v.id==="string"&&/^[a-f0-9]{24}$/i.test(v.id)&&typeof v.checkedInAt==="string"&&Number.isFinite(Date.parse(v.checkedInAt));
}
export function createScanLatch(clearFrames=3){let last:string|null=null,empty=0;return {accept(value:string|null){if(!value){if(++empty>=clearFrames)last=null;return false;}empty=0;if(last===value)return false;last=value;return true;}};}
export function remainingSeconds(expiresAt:number,now=Date.now()){return Number.isFinite(expiresAt)&&Number.isFinite(now)?Math.max(0,Math.ceil((expiresAt-now)/1000)):0;}
