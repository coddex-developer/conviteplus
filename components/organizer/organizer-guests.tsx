"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { IndividualInvitationControls } from "@/components/organizer/individual-invitation-controls";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { GuestStatus } from "@/lib/event-management-types";

const labels: Record<GuestStatus, string> = { pending: "Pendente", confirmed: "Vou", maybe: "Talvez", declined: "Não vou" };

type GuestRow = { id: string; name: string; phone: string; status: GuestStatus; companionCount: number; childCompanionCount?: number; linked: boolean; answers?: Record<string, string> };

function GuestForm({ eventId, row }: { eventId: string; row?: GuestRow }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const prefix = row?.id ?? "novo";
  const endpoint = `/api/organizador/eventos/${eventId}/convidados${row ? `?convidado=${row.id}` : ""}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: row ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          phone: String(data.get("phone") ?? "").trim() || null,
          status: data.get("status") ?? row?.status ?? "pending",
        }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar.");
      if (!row) form.reset();
      toast.success(row ? "Convidado atualizado" : "Convidado adicionado");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <Field htmlFor={`${prefix}-name`} label="Nome" required>
        <Input id={`${prefix}-name`} name="name" required minLength={2} maxLength={100} defaultValue={row?.name} />
      </Field>
      <Field htmlFor={`${prefix}-phone`} label="Telefone">
        <Input id={`${prefix}-phone`} name="phone" type="tel" defaultValue={row?.phone} />
      </Field>
      {row?.linked ? (
        <p className="self-center text-sm text-app-ink-muted">Presença atualizada pelo próprio convidado.</p>
      ) : (
        <Field htmlFor={`${prefix}-status`} label="Resposta">
          <Select id={`${prefix}-status`} name="status" defaultValue={row?.status ?? "pending"}>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </Field>
      )}
      <div className="sm:col-span-3">
        <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Salvando…" : row ? "Salvar convidado" : "Adicionar convidado"}</Button>
      </div>
    </form>
  );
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

export function OrganizerGuests({ eventId, guests, archived, invitationsEnabled, questions = [] }: {
  eventId: string; guests: GuestRow[]; archived: boolean; invitationsEnabled: boolean;
  questions?: { id: string; prompt: string }[];
}) {
  return (
    <div className="space-y-5">
      {!archived && (
        <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
          <summary className="cursor-pointer font-heading font-semibold">Adicionar convidado</summary>
          <div className="mt-4"><GuestForm eventId={eventId} /></div>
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
                  <summary className="cursor-pointer text-sm font-medium text-app-brand-ink">Editar dados de {row.name}</summary>
                  <div className="mt-4"><GuestForm eventId={eventId} row={row} /></div>
                </details>
              )}
              {invitationsEnabled && <IndividualInvitationControls eventId={eventId} guestId={row.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
