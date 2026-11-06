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
import { EventCore } from "@/lib/event-management-types";
import { toast } from "sonner";

type Props = {
  event: EventCore;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

export function EventSettingsDialog({
  event,
  open,
  onOpenChange,
  onSaved,
}: Props) {
  const [allowRsvpChanges, setAllowRsvpChanges] = useState(
    event.allowRsvpChanges,
  );
  const [allowOpenList, setAllowOpenList] = useState(event.allowOpenList);
  const [saving, setSaving] = useState(false);

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/dashboard/events/${event._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowRsvpChanges, allowOpenList }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar as configurações.");
      }

      toast.success("Configurações atualizadas");
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error("Erro ao salvar configurações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Preferências do evento
          </p>
          <DialogTitle className="font-heading text-2xl font-semibold">
            Configurações
          </DialogTitle>
          <DialogDescription>
            Controle como os convidados podem responder ao convite.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-3" onSubmit={submit}>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-4 transition hover:border-primary/30">
            <input
              checked={!allowRsvpChanges}
              className="mt-1 size-4 accent-primary"
              onChange={(change) =>
                setAllowRsvpChanges(!change.target.checked)
              }
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold">
                Desativar alteração de confirmação
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                Quem já respondeu não poderá mudar seu status. Convites
                adicionados manualmente e ainda pendentes continuam podendo
                enviar a primeira resposta.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-4 transition hover:border-primary/30">
            <input
              checked={!allowOpenList}
              className="mt-1 size-4 accent-primary"
              onChange={(change) => setAllowOpenList(!change.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold">
                Bloquear entrada na lista aberta
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                Novos convidados não poderão entrar pelo link público. Os
                convidados que você adicionar manualmente ainda poderão
                confirmar.
              </span>
            </span>
          </label>

          <DialogFooter className="pt-4">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancelar
            </Button>
            <Button disabled={saving} type="submit">
              {saving ? "Salvando..." : "Salvar configurações"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
