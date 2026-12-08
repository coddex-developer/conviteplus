"use client";
import {useConfirmAction} from "@/components/ui/use-confirm-action";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GiftItemSummary, type GiftItem } from "@/components/gift-list";
import { GiftEditor, giftPayload, type GiftDraft } from "@/components/organizer/gift-editor";

export function OrganizerGifts({ eventId, items, archived }: { eventId: string; items: GiftItem[]; archived: boolean }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const router=useRouter();
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [editor,setEditor]=useState<{item?:GiftDraft}|null>(null);
  async function change(body: Record<string, unknown>) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/presentes`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setMessage("Lista atualizada.");
      router.refresh();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar a lista.");
      return false;
    } finally { setPending(false); }
  }


  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-app-line bg-app-surface p-4">
      <div><h2 className="font-heading text-lg font-semibold">Seus presentes</h2><p className="text-sm text-app-ink-muted">{items.length} itens · {items.filter(i=>i.kind==="pix").length} contribuições Pix</p></div>
      {!archived&&<Button type="button" disabled={pending||items.length>=100} onClick={()=>setEditor({})}><Plus/>Adicionar presente</Button>}
    </div>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {!items.length&&<p className="rounded-xl border border-dashed border-app-line p-6 text-center text-sm text-app-ink-muted">Adicione um presente físico ou uma contribuição Pix para começar.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item,index)=><li key={item.id} className="min-w-0 space-y-3 rounded-2xl border border-app-line bg-app-surface p-4 shadow-app-xs">
        <GiftItemSummary item={item}/>
        {item.kind==="pix"?<p className="text-xs text-app-ink-muted">Transferência direta · sem reserva ou confirmação automática</p>:<>
          {item.reservations.map(reservation=><div key={reservation.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-app-line pt-2"><span className="text-sm">{reservation.name}</span>{!archived&&<Button size="sm" variant="outline" disabled={pending} onClick={()=>void change({action:"receive",id:item.id,reservationId:reservation.id})}>Confirmar recebido</Button>}</div>)}
          {item.receivedFrom.map(reservation=><p key={reservation.id} className="text-sm text-app-ink-muted">Recebido de {reservation.name}</p>)}
        </>}
        {!archived&&<div className="flex flex-wrap gap-2 border-t border-app-line pt-3">
          <Button size="sm" variant="outline" disabled={pending} onClick={()=>setEditor({item})}>Editar</Button>
          <Button size="sm" variant="outline" disabled={pending||index===0} onClick={()=>void change({action:"reorder",id:item.id,order:index-1})}>Subir</Button>
          <Button size="sm" variant="outline" disabled={pending||index===items.length-1} onClick={()=>void change({action:"reorder",id:item.id,order:index+1})}>Descer</Button>
          {item.kind!=="pix"&&item.available>0&&<Button size="sm" variant="outline" disabled={pending} onClick={()=>void change({action:"receive",id:item.id})}>Recebido fora da lista</Button>}
          {!item.reserved&&!item.received&&<Button size="sm" variant="ghost" disabled={pending} onClick={async()=>{if(await confirmAction("Remover este presente?",{title:"Remover presente",confirmLabel:"Remover"}))void change({action:"remove",id:item.id})}}>Remover</Button>}
        </div>}
      </li>)}
    </ul>
    {editor&&<GiftEditor item={editor.item} onClose={()=>setEditor(null)} onSave={gift=>change(editor.item?.id?{action:"edit",id:editor.item.id,gift:giftPayload(gift)}:{action:"add",gift:giftPayload(gift)})}/>}
    {confirmationDialog}
  </div>;
}
