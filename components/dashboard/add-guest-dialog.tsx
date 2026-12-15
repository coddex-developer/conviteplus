"use client";

import { ControlInput } from "@/components/ui/controls";
import { FormEvent, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { toast } from "sonner";
import Link from "next/link";
import { OrganizerGuestForm, type OrganizerGuestFormOptions } from "@/components/organizer/organizer-guests";

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
  organizer?: boolean;
  organizerGuestOptions?: OrganizerGuestFormOptions;
};

export function AddGuestDialog(props: Props) {
  if (!props.organizer) return <AdminAddGuestDialog {...props} />;
  return <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Adicionar convidado</DialogTitle>
        <DialogDescription>Cadastre a pessoa e, se desejar, registre a resposta recebida.</DialogDescription>
      </DialogHeader>
      {props.organizerGuestOptions ? <OrganizerGuestForm eventId={props.eventId} {...props.organizerGuestOptions} onSaved={props.onAdded} /> : <Link href={`/organizador/eventos/${props.eventId}/convidados`} onClick={() => props.onOpenChange(false)} className="text-app-brand-ink underline">Abrir cadastro de convidados</Link>}
      <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>Fechar</Button>
    </DialogContent>
  </Dialog>;
}

function AdminAddGuestDialog({
  eventId,
  open,
  onOpenChange,
  onAdded,
}: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(
        `/api/dashboard/events/${eventId}/guests`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, phone }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível adicionar o convidado.");
      }

      toast.success("Convidado adicionado", {
        description: `${name} está na lista como pendente.`,
      });
      setName("");
      setPhone("");
      onOpenChange(false);
      onAdded();
    } catch (error) {
      toast.error("Erro ao adicionar convidado", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Lista de convidados
          </p>
          <DialogTitle className="font-heading text-2xl font-semibold">
            Adicionar convidado
          </DialogTitle>
          <DialogDescription>
            O convidado será incluído como pendente. O telefone é um dado de contato, não uma forma de autenticação.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <label className="block space-y-2 text-sm font-medium">
            Nome completo
            <ControlInput
              autoComplete="name"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Telefone com DDD
            <BrazilianPhoneInput
              autoComplete="tel"
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
              onChange={setPhone}
              placeholder="(11) 99999-9999"
              required
              value={phone}
            />
          </label>

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancelar
            </Button>
            <Button disabled={saving} type="submit">
              {saving ? "Adicionando..." : "Adicionar à lista"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
