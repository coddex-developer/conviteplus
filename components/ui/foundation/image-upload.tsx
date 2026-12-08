"use client";
import {useId,useRef,useEffect,useState} from "react";
import {ImagePlus,Trash2,UploadCloud} from "lucide-react";
import {AppButton} from "./app-button";
import {IMAGE_TYPES,MAX_IMAGE_BYTES,validateImageFile} from "./image-file";
import styles from "./foundation.module.css";

export function ImageUpload({label,onChange,maxBytes=MAX_IMAGE_BYTES,disabled=false}:{label:string;onChange:(file:File|null)=>void;maxBytes?:number;disabled?:boolean}){
 const id=useId(),input=useRef<HTMLInputElement>(null),generation=useRef(0),url=useRef<string|null>(null);
 const [preview,setPreview]=useState<{src:string;name:string;size:number}|null>(null),[error,setError]=useState(""),[pending,setPending]=useState(false),[dragging,setDragging]=useState(false);
 useEffect(()=>()=>{generation.current++;if(url.current)URL.revokeObjectURL(url.current);},[]);
 function remove(){generation.current++;if(url.current)URL.revokeObjectURL(url.current);url.current=null;setPreview(null);setError("");setPending(false);if(input.current)input.current.value="";onChange(null);}
 async function select(file:File|undefined){
  if(!file||disabled)return;
  const turn=++generation.current;setError("");setPending(true);
  let next:string|null=null;
  try{
   const invalid=await validateImageFile(file,maxBytes);
   if(turn!==generation.current)return;
   if(invalid){setError(invalid);return;}
   next=URL.createObjectURL(file);
   const image=new Image();image.src=next;await image.decode();
   if(image.naturalWidth<1||image.naturalHeight<1||image.naturalWidth*image.naturalHeight>40_000_000)throw Error("Dimensões inválidas");
   if(turn!==generation.current)return;
   if(url.current)URL.revokeObjectURL(url.current);
   url.current=next;setPreview({src:next,name:file.name,size:file.size});next=null;onChange(file);
  }catch{if(turn===generation.current)setError("Não foi possível abrir a imagem. Escolha outro arquivo.");}
  finally{if(next)URL.revokeObjectURL(next);if(turn===generation.current)setPending(false);}
 }
 return <div className={styles.field}>
  <p id={id+"-label"} className={styles.label}>{label}</p>
  <div role="group" aria-labelledby={id+"-label"} className={styles.uploadZone} data-dragging={dragging?"true":undefined}
   onDragOver={e=>{e.preventDefault();if(!disabled)setDragging(true);}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDragging(false);}}
   onDrop={e=>{e.preventDefault();setDragging(false);void select(e.dataTransfer.files[0]);}}>
   <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} aria-label={label} disabled={disabled} hidden onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void select(file);}}/>
   {preview?<div className={styles.previewBox}>
    {/* Object URLs are transient local files, not remote images; optimization is not applicable. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={preview.src} alt="Prévia da imagem selecionada" className={styles.imagePreview}/>
    <div className={styles.fileInfo}><strong>{preview.name}</strong><span className={styles.subtitle}>{Math.max(1,Math.round(preview.size/1024))} KB · Selecionada localmente</span></div>
   </div>:<><span className={styles.uploadIcon}><ImagePlus size={26} aria-hidden="true"/></span><strong>Arraste uma imagem ou selecione um arquivo</strong><p className={styles.subtitle}>JPG, PNG ou WebP · até {Math.round(maxBytes/1024/1024)} MB</p></>}
   <div className={styles.row}><AppButton variant="secondary" disabled={disabled} loading={pending} onClick={()=>input.current?.click()}><UploadCloud size={16} aria-hidden="true"/>{preview?"Trocar imagem":"Selecionar imagem"}</AppButton>{preview&&<AppButton variant="destructive" disabled={disabled} onClick={remove}><Trash2 size={16} aria-hidden="true"/>Remover imagem</AppButton>}</div>
  </div>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <p className={styles.hint}>A seleção não envia arquivos ao servidor. O formulário decide quando salvar.</p>
 </div>;
}
