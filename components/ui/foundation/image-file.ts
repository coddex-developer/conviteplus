export const MAX_IMAGE_BYTES=5*1024*1024;
export const IMAGE_TYPES=["image/jpeg","image/png","image/webp"] as const;
export async function validateImageFile(file:File,maxBytes=MAX_IMAGE_BYTES):Promise<string|null>{
 if(!IMAGE_TYPES.some(type=>type===file.type))return "Selecione uma imagem JPG, PNG ou WebP.";
 if(file.size===0||file.size>maxBytes)return "A imagem excede o tamanho permitido ou está vazia.";
 const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const png=[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 const jpeg=b[0]===255&&b[1]===216&&b[2]===255;
 const webp=String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
 if(!(file.type==="image/png"?png:file.type==="image/jpeg"?jpeg:webp))return "O conteúdo da imagem não corresponde ao formato informado.";
 return null;
}
