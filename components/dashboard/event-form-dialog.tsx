"use client";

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
import { EventCore, EventDraft } from "@/lib/event-management-types";
import { toast } from "sonner";

type Props = {
  open: boolean;
  event?: EventCore | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

const emptyDraft: EventDraft = {
  image: "",
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "",
  allowCompanions: false,
  rsvpDeadline: null,
};

const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

function toLocalDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function EventFormDialog({ open, event, onOpenChange, onSaved }: Props) {
  const [form, setForm] = useState<EventDraft>(() =>
    event
      ? {
          image: event.image,
          eventName: event.eventName,
          dateOfEvent: event.dateOfEvent,
          timeOfEvent: event.timeOfEvent,
          addressOfEvent: event.addressOfEvent,
          city: event.city,
          state: event.state,
          allowCompanions: event.allowCompanions,
          rsvpDeadline: toLocalDateTime(event.rsvpDeadline),
        }
      : emptyDraft,
  );
  const [saving, setSaving] = useState(false);

  function update<K extends keyof EventDraft>(key: K, value: EventDraft[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        rsvpDeadline: form.rsvpDeadline
          ? new Date(form.rsvpDeadline).toISOString()
          : null,
      };
      const response = await fetch(
        event ? `/api/event/${event._id}` : "/api/event",
        {
          method: event ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar o evento.");
      }

      toast.success(event ? "Evento atualizado" : "Evento criado", {
        description: event
          ? "As informações foram salvas."
          : "Seu evento já está disponível no painel.",
      });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error("Não foi possível salvar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            {event ? "Atualizar informações" : "Novo convite"}
          </p>
          <DialogTitle className="font-heading text-2xl font-semibold">
            {event ? "Editar evento" : "Criar evento"}
          </DialogTitle>
          <DialogDescription>
            Preencha os detalhes que seus convidados verão no convite.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              Nome do evento
              <input
                className={inputClass}
                onChange={(e) => update("eventName", e.target.value)}
                required
                value={form.eventName}
              />
            </label>
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              URL da imagem
              <input
                className={inputClass}
                onChange={(e) => update("image", e.target.value)}
                placeholder="https://..."
                required
                type="url"
                value={form.image}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Data
              <input
                className={inputClass}
                onChange={(e) => update("dateOfEvent", e.target.value)}
                required
                type="date"
                value={form.dateOfEvent}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Horário
              <input
                className={inputClass}
                onChange={(e) => update("timeOfEvent", e.target.value)}
                required
                type="time"
                value={form.timeOfEvent}
              />
            </label>
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              Endereço
              <input
                className={inputClass}
                onChange={(e) => update("addressOfEvent", e.target.value)}
                required
                value={form.addressOfEvent}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Cidade
              <input
                className={inputClass}
                onChange={(e) => update("city", e.target.value)}
                required
                value={form.city}
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              Estado
              <input
                className={inputClass}
                maxLength={2}
                onChange={(e) => update("state", e.target.value.toUpperCase())}
                placeholder="SP"
                required
                value={form.state}
              />
            </label>
            <label className="space-y-2 text-sm font-medium sm:col-span-2">
              Prazo de confirmação
              <input
                className={inputClass}
                onChange={(e) => update("rsvpDeadline", e.target.value)}
                type="datetime-local"
                value={form.rsvpDeadline ?? ""}
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-muted/30 p-4">
            <input
              checked={form.allowCompanions}
              className="mt-0.5 size-4 accent-primary"
              onChange={(e) => update("allowCompanions", e.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold">
                Permitir acompanhantes
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Os convidados poderão informar quantas pessoas vão com eles.
              </span>
            </span>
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
              {saving ? "Salvando..." : event ? "Salvar alterações" : "Criar evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
