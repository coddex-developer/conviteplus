"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AlertTriangle} from "lucide-react";
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogAction,AlertDialogCancel} from "@/components/ui/alert-dialog";

type Options={title?:string;confirmLabel?:string;destructive?:boolean};
type Request={message:string;options:Options};
export function useConfirmAction(){
 const [request,setRequest]=useState<Request|null>(null);
 const pending=useRef<((accepted:boolean)=>void)|null>(null);
 const cancelButton=useRef<HTMLButtonElement>(null);
 const settle=useCallback((accepted:boolean)=>{
  const resolve=pending.current;
  pending.current=null;
  setRequest(null);
  resolve?.(accepted);
 },[]);
 useEffect(()=>()=>{const resolve=pending.current;pending.current=null;resolve?.(false);},[]);
 const confirmAction=useCallback((message:string,options:Options={})=>{
  // Ignore overlapping requests; never confirm an action implicitly.
  if(pending.current)return Promise.resolve(false);
  return new Promise<boolean>(resolve=>{pending.current=resolve;setRequest({message,options});});
 },[]);
 const confirmationDialog=<AlertDialog open={request!==null} onOpenChange={open=>{if(!open)settle(false);}}>
  <AlertDialogContent className="w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" initialFocus={cancelButton}>
   <AlertDialogHeader className="block space-y-3 text-left">
    <span className="inline-flex size-11 items-center justify-center rounded-app-lg bg-app-warning-soft text-app-warning-ink"><AlertTriangle aria-hidden="true" className="size-5"/></span>
    <AlertDialogTitle>{request?.options.title??"Confirmar ação"}</AlertDialogTitle>
    <AlertDialogDescription>{request?.message??""}</AlertDialogDescription>
   </AlertDialogHeader>
   <AlertDialogFooter>
    <AlertDialogCancel ref={cancelButton} className="min-h-11" onClick={()=>settle(false)}>Cancelar</AlertDialogCancel>
    <AlertDialogAction type="button" className="min-h-11" variant={request?.options.destructive===false?"default":"destructive"} onClick={()=>settle(true)}>{request?.options.confirmLabel??"Confirmar"}</AlertDialogAction>
   </AlertDialogFooter>
  </AlertDialogContent>
 </AlertDialog>;
 return {confirmAction,confirmationDialog};
}
