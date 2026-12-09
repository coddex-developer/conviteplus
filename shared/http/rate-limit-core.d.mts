export function rateBucket(action:string,subject:string,windowSeconds:number,now?:number):{id:string;expiresAt:Date};
export function consumeRateLimit(store:{increment:(id:string,expiresAt:Date)=>Promise<number>},options:{action:string;subject:string;limit:number;windowSeconds:number;now?:number}):Promise<boolean>;
