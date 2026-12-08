export async function readSmallJson(request:Request,maxBytes=2048):Promise<unknown>{
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>196608||!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("content-type")??""))return null;
 const length=request.headers.get("content-length");if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))return null;
 const reader=request.body?.getReader();if(!reader)return null;
 try{const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,text="";while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){void reader.cancel().catch(()=>{});return null;}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode()) as unknown;}
 catch{void reader.cancel().catch(()=>{});return null;}finally{reader.releaseLock();}
}
