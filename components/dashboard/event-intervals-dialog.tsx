"use client";

import { ControlInput } from "@/components/ui/controls";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  organizer?: boolean;
};

export function notificationsEndpoint(eventId: string, organizer: boolean) {
  return organizer
    ? `/api/organizador/eventos/${eventId}/notificacoes`
    : `/api/dashboard/events/${eventId}/notifications`;
}

type IntervalsData = {
  emailConfirmedReminderDays: number;
  emailMaybeReminderDays: number;
  emailMaybeFinalReminderDays: number;
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

export function EventIntervalsDialog({
  eventId,
  open,
  onOpenChange,
  onSaved,
  organizer = false,
}: Props) {
  const endpoint = notificationsEndpoint(eventId, organizer);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmedDays, setConfirmedDays] = useState("1");
  const [maybeDays, setMaybeDays] = useState("3");
  const [finalDays, setFinalDays] = useState("1");

  useEffect(() => {
    if (!open) return;
    let active = true;
    const loadingTimer = window.setTimeout(() => setLoading(true), 0);
    fetch(endpoint, {
      cache: "no-store",
    })
      .then(async (response) => {
        const data = (await response.json()) as
          | IntervalsData
          | { message?: string };
        if (!response.ok || !("emailConfirmedReminderDays" in data)) {
          throw new Error(
            !("emailConfirmedReminderDays" in data) && data.message
              ? data.message
              : "Não foi possível carregar os intervalos.",
          );
        }
        return data;
      })
      .then((data) => {
        if (!data || !active) return;
        setConfirmedDays(String(data.emailConfirmedReminderDays));
        setMaybeDays(String(data.emailMaybeReminderDays));
        setFinalDays(String(data.emailMaybeFinalReminderDays));
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error("Não foi possível carregar os intervalos", {
          description:
            error instanceof Error ? error.message : "Feche e abra novamente.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(loadingTimer);
    };
  }, [endpoint, open]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(
        endpoint,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emailConfirmedReminderDays: Number(confirmedDays),
            emailMaybeReminderDays: Number(maybeDays),
            emailMaybeFinalReminderDays: Number(finalDays),
          }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      toast.success("Intervalos de envio atualizados");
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-semibold">
            Intervalos de envio
          </DialogTitle>
          <DialogDescription>
            Defina com quantos dias de antecedência os e-mails automáticos deste
            evento são disparados. Essas configurações valem apenas para este
            evento.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <PageSpinner mode="section" label="Carregando intervalos" />
        ) : (
          <form className="space-y-4" onSubmit={save}>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">
                Confirmados — dias antes do evento
              </span>
              <ControlInput
                className={inputClass}
                max={365}
                min={0}
                onChange={(event) => setConfirmedDays(event.target.value)}
                type="number"
                value={confirmedDays}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">
                Talvez — dias antes do prazo
              </span>
              <ControlInput
                className={inputClass}
                max={365}
                min={0}
                onChange={(event) => setMaybeDays(event.target.value)}
                type="number"
                value={maybeDays}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">
                Talvez — lembrete final (dias)
              </span>
              <ControlInput
                className={inputClass}
                max={365}
                min={0}
                onChange={(event) => setFinalDays(event.target.value)}
                type="number"
                value={finalDays}
              />
            </label>

            <DialogFooter className="pt-2">
              <Button
                onClick={() => onOpenChange(false)}
                type="button"
                variant="outline"
              >
                Cancelar
              </Button>
              <Button disabled={saving} type="submit">
                {saving ? "Salvando..." : "Salvar intervalos"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

