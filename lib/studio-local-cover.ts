"use client";

import { prepareImageForUpload } from "@/lib/client-image-upload";


type LocalCover = { dataUrl: string; uploadedUrl?: string };
const databaseName = "conviteplus-studio";
const storeName = "covers";
export const pendingCoverKey = (eventId: string) => "event:" + eventId;

async function openCoverDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o armazenamento local."));
    request.onblocked = () => reject(new Error("Feche as outras abas do estúdio e tente novamente."));
  });
}

async function coverRequest<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openCoverDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? request.error ?? new Error("Não foi possível salvar a imagem neste navegador."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Armazenamento da imagem interrompido."));
    });
  } finally { database.close(); }
}

export const readLocalCover = (key: string) => coverRequest<LocalCover | undefined>("readonly", store => store.get(key));
export const saveLocalCover = (key: string, cover: LocalCover) => coverRequest<IDBValidKey>("readwrite", store => store.put(cover, key));
export const removeLocalCover = (key: string) => coverRequest<undefined>("readwrite", store => store.delete(key));
export const isLocalCover = (image: string) => image.startsWith("data:image/jpeg;base64,");

export async function uploadCover(file: File, onProgress: (value: number) => void) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
  }
  if (file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("A imagem deve ter no máximo 5 MB.");
  }
  const body = new FormData();
  body.set("file", await prepareImageForUpload(file));
  const url = await new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/organizador/uploads/image");
    request.timeout = 60_000;
    request.upload.onprogress = event => {
      // The final 10% covers server image verification and storage.
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 90));
    };
    request.onerror = () => reject(new Error("A conexão caiu durante o envio. Tente novamente."));
    request.ontimeout = () => reject(new Error("O envio demorou demais. Tente novamente."));
    request.onabort = () => reject(new Error("Envio interrompido."));
    request.onload = () => {
      try {
        const result = JSON.parse(request.responseText) as { url?: string; message?: string };
        if (request.status < 200 || request.status >= 300 || typeof result.url !== "string") throw new Error(result.message ?? "Não foi possível enviar a imagem.");
        const image = new URL(result.url);
        if (image.protocol !== "https:" || image.hostname !== "res.cloudinary.com") throw new Error("O serviço de imagens devolveu uma resposta inválida.");
        resolve(image.href);
      } catch (error) { reject(error instanceof Error ? error : new Error("Resposta de imagem inválida.")); }
    };
    request.send(body);
  });
  onProgress(100);
  return url;
}

export async function uploadStoredCover(key: string, onProgress: (value: number) => void = () => {}): Promise<string> {
  const cover = await readLocalCover(key);
  if (!cover || !isLocalCover(cover.dataUrl)) throw new Error("A foto está em outro navegador ou não está mais disponível. Abra o estúdio e selecione a imagem novamente.");
  if (cover.uploadedUrl) return cover.uploadedUrl;
  const blob = await (await fetch(cover.dataUrl)).blob();
  const url = await uploadCover(new File([blob], "convite.jpg", { type: "image/jpeg" }), onProgress);
  // Preserve a successful upload for retries if saving or publishing fails.
  await saveLocalCover(key, { ...cover, uploadedUrl: url });
  return url;
}

/** Ticket banners stay in IndexedDB until explicit publication. */
export const ticketDraftCoverKey=(scope:string)=>"ticket-draft:"+scope;
export async function saveTicketCover(key:string,file:File){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size<=0||file.size>5*1024*1024)throw Error("Escolha JPG, PNG ou WebP de até 5 MB.");
  const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(Error("Imagem inválida."));reader.onerror=()=>reject(Error("Não foi possível ler a imagem."));reader.readAsDataURL(file);});
  await saveLocalCover(key,{dataUrl});
  return dataUrl;
}
export async function uploadTicketCover(key:string,onProgress:(value:number)=>void=()=>{}){
 const cover=await readLocalCover(key);
 if(!cover||!/^data:image\/(jpeg|png|webp);base64,/.test(cover.dataUrl))throw Error("O banner está salvo em outro navegador. Volte às informações e selecione a imagem novamente.");
 if(cover.uploadedUrl)return cover.uploadedUrl;
 const blob=await (await fetch(cover.dataUrl)).blob();
 const url=await uploadCover(new File([blob],"banner."+ (blob.type==="image/jpeg"?"jpg":blob.type.split("/")[1]),{type:blob.type}),onProgress);
 await saveLocalCover(key,{...cover,uploadedUrl:url});
 return url;
}
