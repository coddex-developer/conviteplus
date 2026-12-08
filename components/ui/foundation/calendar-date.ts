export function validCivilDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith("0000"))return false;
 const d=new Date(value+"T00:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function monthDays(month:string){
 if(!validCivilDate(month+"-01"))return [];
 const start=new Date(month+"-01T00:00:00Z"),offset=(start.getUTCDay()+6)%7;
 const end=new Date(start);end.setUTCMonth(end.getUTCMonth()+1,0);
 return [...Array<string|null>(offset).fill(null),...Array.from({length:end.getUTCDate()},(_,i)=>month+"-"+String(i+1).padStart(2,"0"))];
}
export function moveMonth(month:string,delta:number){
 if(!validCivilDate(month+"-01")||!Number.isInteger(delta))return month;
 const d=new Date(month+"-01T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+delta);
 return d.getUTCFullYear()<1||d.getUTCFullYear()>9999?month:d.toISOString().slice(0,7);
}
export function moveDay(value:string,delta:number,min="0001-01-01",max="9999-12-31"){
 if(!validCivilDate(value))return min;
 const d=new Date(value+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+delta);
 if(d.getUTCFullYear()<1)return min;if(d.getUTCFullYear()>9999)return max;
 const iso=d.toISOString().slice(0,10);return iso<min?min:iso>max?max:iso;
}
