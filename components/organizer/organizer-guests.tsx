"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { IndividualInvitationControls } from "@/components/organizer/individual-invitation-controls";
import { Button } from "@/components/ui/button";
import { Check, Info, Link2, UserRoundPlus } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { GuestStatus } from "@/lib/event-management-types";

const labels: Record<GuestStatus, string> = { pending: "Pendente", confirmed: "Vou", maybe: "Talvez", declined: "Não vou" };

type Question = { id: string; prompt: string; type?: string; options?: string[]; required?: boolean };
const channels = { phone: "Ligação", whatsapp: "WhatsApp", person: "Pessoalmente", other: "Outro meio" } as const;
type Channel = keyof typeof channels;
type GuestRow = { id: string; name: string; phone: string; status: GuestStatus; companionCount: number; childCompanionCount?: number; linked: boolean; assistedChannel?: Channel | null; assistedAt?: string | null; assistedNote?: string; respondedOnline?: boolean; checkedInAt?: string | null; answers?: Record<string, string> };

export type OrganizerGuestFormOptions = { allowCompanions: boolean; maxCompanionsPerGuest: number | null; questions: Question[]; invitationsEnabled: boolean };

export function OrganizerGuestForm({ eventId, row, allowCompanions, maxCompanionsPerGuest, questions, invitationsEnabled, onSaved }: OrganizerGuestFormOptions & { eventId: string; row?: GuestRow; onSaved?: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const [status,setStatus]=useState<GuestStatus>(row?.status ?? "pending");
  const [added,setAdded]=useState<{id:string;name:string;phone:string}|null>(null);
  const prefix = useId();
  const endpoint = `/api/organizador/eventos/${eventId}/convidados${row ? `?convidado=${row.id}` : ""}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    saving.current = true;
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: row ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          phone: String(data.get("phone") ?? "").trim() || null,
          status: row?.linked ? row.status : status,
          ...(!row?.linked && status!=="pending" ? { companionCount: status==="confirmed" ? Number(data.get("adults")??0)+Number(data.get("children")??0):0, childCompanionCount: status==="confirmed"?Number(data.get("children")??0):0, assistedChannel: data.get("channel")||"other", assistedNote: String(data.get("note")??""), ...(questions.length&&status==="confirmed"?{answers:Object.fromEntries(questions.map(q=>[q.id,String(data.get("answer-"+q.id)??"")]))}:{}) } : {}),
        }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json() as { message?: string; id?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar.");
      if (!row) { if(result.id)setAdded({id:result.id,name:String(data.get("name")),phone:String(data.get("phone")??"")}); form.reset(); setStatus("pending"); }
      toast.success(row ? "Convidado atualizado" : "Convidado adicionado");
      onSaved?.();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (added) return <div className="space-y-3">
    <div className="rounded-app-lg bg-app-success-soft p-3 text-app-success-ink"><p className="font-semibold">{added.name} está na lista!</p><p className="mt-1 text-sm">A pessoa não precisa ter uma conta para participar. {invitationsEnabled?"Se desejar, envie um convite individual para vincular a conta depois.": "Você pode registrar a presença manualmente."}</p></div>
    {invitationsEnabled&&<IndividualInvitationControls eventId={eventId} guestId={added.id} phone={added.phone}/>}
    <Button type="button" variant="outline" onClick={()=>setAdded(null)}>Adicionar outro convidado</Button>
  </div>;

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <Field htmlFor={`${prefix}-name`} label="Nome completo" required>
        <Input id={`${prefix}-name`} name="name" required minLength={2} maxLength={100} defaultValue={row?.name} />
      </Field>
      <Field htmlFor={`${prefix}-phone`} label="Telefone / WhatsApp (opcional)">
        <Input id={`${prefix}-phone`} name="phone" type="tel" defaultValue={row?.phone} />
      </Field>
      {row?.linked ? (
        <p className="self-center text-sm text-app-ink-muted">Presença atualizada pelo próprio convidado.</p>
      ) : (
        <Field htmlFor={`${prefix}-status`} label="Resposta">
          <Select id={`${prefix}-status`} name="status" value={status} onChange={event=>setStatus(event.target.value as GuestStatus)}>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </Field>
      )}
      {!row?.linked&&status!=="pending"&&<>
        {status==="confirmed"&&allowCompanions&&<div className="grid grid-cols-2 gap-2 sm:col-span-3">
          <Field htmlFor={prefix+"-adults"} label="Adultos acompanhantes"><Input id={prefix+"-adults"} name="adults" type="number" inputMode="numeric" min={0} max={maxCompanionsPerGuest??10000} defaultValue={Math.max(0,(row?.companionCount??0)-(row?.childCompanionCount??0))}/></Field>
          <Field htmlFor={prefix+"-children"} label="Crianças acompanhantes"><Input id={prefix+"-children"} name="children" type="number" inputMode="numeric" min={0} max={maxCompanionsPerGuest??10000} defaultValue={row?.childCompanionCount??0}/></Field>
          {maxCompanionsPerGuest!==null&&<p className="col-span-2 text-xs text-app-ink-muted">Limite: {maxCompanionsPerGuest} acompanhantes além do convidado.</p>}
        </div>}
        <Field className="sm:col-span-3" htmlFor={prefix+"-channel"} label="Confirmação recebida por"><Select id={prefix+"-channel"} name="channel" defaultValue={row?.assistedChannel??"other"}>{Object.entries(channels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</Select></Field>
        <Field className="sm:col-span-3" htmlFor={prefix+"-note"} label="Observação interna (opcional)"><Textarea id={prefix+"-note"} name="note" maxLength={300} rows={2} defaultValue={row?.assistedNote}/></Field>
        {status==="confirmed"&&questions.map(q=><Field key={q.id} className="sm:col-span-3" htmlFor={prefix+"-answer-"+q.id} label={q.prompt}>{q.type==="choice"?<Select id={prefix+"-answer-"+q.id} name={"answer-"+q.id} defaultValue={row?.answers?.[q.id]??""}><option value="">Não informado</option>{q.options?.map(option=><option key={option} value={option}>{option}</option>)}</Select>:<Input id={prefix+"-answer-"+q.id} name={"answer-"+q.id} maxLength={500} defaultValue={row?.answers?.[q.id]??""}/>}</Field>)}
      </>}
      {!row&&<p className="flex gap-2 rounded-app-lg bg-app-surface-muted p-3 text-sm text-app-ink-muted sm:col-span-3"><Info className="mt-0.5 size-4 shrink-0" aria-hidden="true"/> Basta informar o nome. Registre a presença aqui se a pessoa não usa internet. O telefone é apenas para contato; o login continua por e-mail.</p>}
      <div className="sm:col-span-3">
        <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Salvando…" : row ? "Salvar convidado" : "Adicionar convidado"}</Button>
      </div>
    </form>
  );
}

function GuestArrival({ eventId, row }: { eventId: string; row: GuestRow }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function toggle() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/convidados?convidado=${row.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ arrived: !row.checkedInAt }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível registrar a chegada.");
      toast.success(row.checkedInAt ? "Registro de chegada desfeito" : "Chegada registrada");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível registrar a chegada.");
    } finally { setPending(false); }
  }
  return <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => void toggle()}>{row.checkedInAt ? "Desfazer chegada" : "Registrar chegada"}</Button>;
}

function GuestRemoval({ eventId, row }: { eventId: string; row: GuestRow }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  async function remove() {
    setPending(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/convidados?convidado=${row.id}`, { method: "DELETE" });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível remover.");
      setOpen(false);
      toast.success("Convidado removido do evento");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    } finally {
      setPending(false);
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" type="button" />}>Remover</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover {row.name} do evento?</AlertDialogTitle>
          <AlertDialogDescription>A entrada e a resposta serão removidas da lista deste evento.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); void remove(); }}>
            {pending ? "Removendo…" : "Remover convidado"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function OrganizerGuests({ eventId, guests, archived, invitationsEnabled, questions = [], allowCompanions = false, maxCompanionsPerGuest = null }: {
  eventId: string; guests: GuestRow[]; archived: boolean; invitationsEnabled: boolean;
  questions?: Question[]; allowCompanions?: boolean; maxCompanionsPerGuest?: number | null;
}) {
  return (
    <div className="space-y-5">
      {!archived && (
        <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
          <summary className="cursor-pointer font-heading font-semibold"><span className="inline-flex items-center gap-2"><UserRoundPlus className="size-4" aria-hidden="true"/> Adicionar convidado</span></summary>
          <div className="mt-4"><OrganizerGuestForm eventId={eventId} questions={questions} allowCompanions={allowCompanions} maxCompanionsPerGuest={maxCompanionsPerGuest} invitationsEnabled={invitationsEnabled}/></div>
        </details>
      )}
      {guests.length > 0 && (
        <ul className="divide-y divide-app-line rounded-[1.75rem] border border-app-line bg-app-surface">
          {guests.map((row) => (
            <li key={row.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{row.name}</p>
                  <p className="text-sm text-app-ink-muted">{row.phone || "Sem telefone"} · {labels[row.status]}{row.companionCount > 0 ? ` · ${row.companionCount - (row.childCompanionCount ?? 0)} adulto(s) e ${row.childCompanionCount ?? 0} criança(s) acompanhantes` : ""}</p>
                </div>
                {!archived && <GuestRemoval eventId={eventId} row={row} />}
              </div>
              <p className="flex flex-wrap items-center gap-2 text-xs text-app-ink-muted"><Link2 aria-hidden="true" className="size-3.5"/>{row.linked?"Conta vinculada":"Sem conta vinculada"}{row.status!=="pending"&&<span>· {row.assistedChannel?"Registrado pelo organizador via "+channels[row.assistedChannel]:row.respondedOnline?"Respondido pelo convidado":!row.linked?"Registro manual":"Resposta registrada"}</span>}</p>
              {row.checkedInAt && <p className="flex items-center gap-1.5 text-xs font-medium text-app-success-ink"><Check aria-hidden="true" className="size-3.5"/> Chegada registrada · {new Date(row.checkedInAt).toLocaleString("pt-BR")}</p>}
              {!archived && (row.status === "confirmed" || row.checkedInAt) && <GuestArrival eventId={eventId} row={row}/>}
              {row.assistedNote&&<p className="break-words text-xs text-app-ink-muted">Observação interna: {row.assistedNote}</p>}
              {Object.keys(row.answers ?? {}).length > 0 && (
                <dl className="grid gap-2 rounded-xl bg-app-surface-muted/60 p-3 text-sm">
                  {Object.entries(row.answers ?? {}).map(([questionId, answer]) => (
                    <div key={questionId}>
                      <dt className="text-xs font-semibold text-app-ink-muted">{questions.find(({ id }) => id === questionId)?.prompt ?? questionId}</dt>
                      <dd className="mt-0.5">{answer}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {!archived && (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-app-brand-ink">{row.linked?"Editar dados":"Registrar presença / editar"}</summary>
                  <div className="mt-4"><OrganizerGuestForm eventId={eventId} row={row} questions={questions} allowCompanions={allowCompanions} maxCompanionsPerGuest={maxCompanionsPerGuest} invitationsEnabled={invitationsEnabled}/></div>
                </details>
              )}
              {invitationsEnabled && <IndividualInvitationControls eventId={eventId} guestId={row.id} phone={row.phone} linked={row.linked}/>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
