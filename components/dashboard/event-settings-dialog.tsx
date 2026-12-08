"use client";

import { ControlInput } from "@/components/ui/controls";
import { FormEvent, useEffect, useState } from "react";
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
  onSaved: (settings: {
    allowRsvpChanges: boolean;
    allowOpenList: boolean;
    published: boolean;
  }) => void;
};

export function EventSettingsDialog({
  event,
  open,
  onOpenChange,
  onSaved,
}: Props) {
  const [disableRsvpChanges, setDisableRsvpChanges] = useState(
    !event.allowRsvpChanges,
  );
  const [blockOpenList, setBlockOpenList] = useState(!event.allowOpenList);
  const [publish, setPublish] = useState(event.published !== false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [settingsLoadFailed, setSettingsLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/dashboard/events/${event._id}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as {
          event?: {
            allowRsvpChanges: boolean;
            allowOpenList: boolean;
            published: boolean;
          };
          message?: string;
        };
        if (!response.ok || !data.event) {
          throw new Error(data.message ?? "Não foi possível carregar as configurações.");
        }
        if (active) {
          setDisableRsvpChanges(!data.event.allowRsvpChanges);
          setBlockOpenList(!data.event.allowOpenList);
          setPublish(data.event.published !== false);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSettingsLoadFailed(true);
        toast.error("Não foi possível carregar as configurações", {
          description:
            error instanceof Error ? error.message : "Feche e abra novamente.",
        });
      })
      .finally(() => {
        if (active) setLoadingSettings(false);
      });

    return () => {
      active = false;
    };
  }, [event._id]);

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/dashboard/events/${event._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowRsvpChanges: !disableRsvpChanges,
          allowOpenList: !blockOpenList,
          published: publish,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        allowRsvpChanges?: boolean;
        allowOpenList?: boolean;
        published?: boolean;
      } | null;
      if (
        !response.ok ||
        !data ||
        typeof data.allowRsvpChanges !== "boolean" ||
        typeof data.allowOpenList !== "boolean" ||
        typeof data.published !== "boolean"
      ) {
        throw new Error(
          data?.message ??
            `Não foi possível salvar as configurações (HTTP ${response.status}).`,
        );
      }

      toast.success("Configurações atualizadas");
      onOpenChange(false);
      onSaved({
        allowRsvpChanges: data.allowRsvpChanges,
        allowOpenList: data.allowOpenList,
        published: data.published,
      });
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
            Controle como os convidados podem responder ao convite e se o
            evento aparece na página inicial.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-3" onSubmit={submit}>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-4 transition hover:border-primary/30">
            <ControlInput
              checked={disableRsvpChanges}
              disabled={loadingSettings || settingsLoadFailed || saving}
              className="mt-1 size-4 accent-primary"
              onChange={(change) => setDisableRsvpChanges(change.target.checked)}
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
            <ControlInput
              checked={blockOpenList}
              disabled={loadingSettings || settingsLoadFailed || saving}
              className="mt-1 size-4 accent-primary"
              onChange={(change) => setBlockOpenList(change.target.checked)}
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

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-4 transition hover:border-primary/30">
            <ControlInput
              checked={publish}
              disabled={loadingSettings || settingsLoadFailed || saving}
              className="mt-1 size-4 accent-primary"
              onChange={(change) => setPublish(change.target.checked)}
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold">Publicar evento</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                Quando desativado, o evento fica como rascunho e não aparece na
                página inicial.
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
            <Button
              disabled={loadingSettings || settingsLoadFailed || saving}
              type="submit"
            >
              {loadingSettings
                ? "Carregando..."
                : settingsLoadFailed
                  ? "Reabra para tentar novamente"
                  : saving
                    ? "Salvando..."
                    : "Salvar configurações"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
