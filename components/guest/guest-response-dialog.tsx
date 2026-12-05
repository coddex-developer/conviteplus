"use client";

import { useState } from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Minus,
  Plus,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { EventCore, GuestStatus } from "@/lib/event-management-types";

type GuestResponse = {
  _id: string;
  eventId: string;
  name: string;
  status: GuestStatus;
  companionCount: number;
  childCompanionCount?: number;
  event: EventCore;
};

type Props = {
  item: GuestResponse;
  requestStatus?: "pending" | "approved" | "rejected";
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
};

type ResponseChoice = Exclude<GuestStatus, "pending">;

const choices: {
  value: ResponseChoice;
  label: string;
  description: string;
  icon: typeof Check;
}[] = [
  {
    value: "confirmed",
    label: "Vou",
    description: "Estarei presente",
    icon: Check,
  },
  {
    value: "maybe",
    label: "Talvez",
    description: "Ainda estou decidindo",
    icon: Clock3,
  },
  {
    value: "declined",
    label: "Não vou",
    description: "Não poderei ir",
    icon: X,
  },
];

function isClosed(event: EventCore) {
  return (
    !!event.rsvpDeadline &&
    new Date(event.rsvpDeadline).getTime() <= Date.now()
  );
}

export function GuestResponseDialog({
  item,
  requestStatus,
  onOpenChange,
  onSaved,
}: Props) {
  const [status, setStatus] = useState<ResponseChoice | null>(
    item.status === "pending" ? null : item.status,
  );
  const [companionCount, setCompanionCount] = useState(item.companionCount);
  const [childCompanionCount, setChildCompanionCount] = useState(item.childCompanionCount ?? 0);
  const [saving, setSaving] = useState(false);

  const responseItem = item;
  const closed = isClosed(responseItem.event);
  const canEdit =
    !closed &&
    (responseItem.event.allowRsvpChanges !== false ||
      responseItem.status === "pending");

  async function saveResponse() {
    if (!status || !canEdit) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/rsvp/${responseItem.eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          companionCount:
            status === "confirmed" && responseItem.event.allowCompanions
              ? companionCount
              : 0,
          childCompanionCount: status === "confirmed" && responseItem.event.allowCompanions ? Math.min(childCompanionCount, companionCount) : 0,
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          result.message ?? "Não foi possível atualizar sua resposta.",
        );
      }

      toast.success("Resposta atualizada");
      await onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível atualizar sua resposta", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      onOpenChange={onOpenChange}
      open
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl gap-0 overflow-y-auto p-0 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:rounded-3xl">
        <div
          aria-hidden="true"
          className="relative min-h-36 overflow-hidden bg-primary/10 sm:min-h-48"
          style={{
            backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 70%), rgb(15 23 42 / 5%)), url("${item.event.image}")`,
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
        >
          <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-7">
            <p className="text-xs font-semibold tracking-[0.16em] text-white/75 uppercase">
              Detalhes do evento
            </p>
            <h2 className="mt-1 font-heading text-2xl font-semibold sm:text-3xl">
              {item.event.eventName}
            </h2>
          </div>
        </div>

        <div className="space-y-6 p-5 sm:p-7">
          <DialogHeader className="sr-only">
            <DialogTitle>{item.event.eventName}</DialogTitle>
            <DialogDescription>
              Detalhes e resposta da sua presença neste evento.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
              <CalendarDays className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Data e horário
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {formatEventDate(item.event.dateOfEvent)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.event.timeOfEvent}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
              <MapPin className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Local
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {item.event.addressOfEvent}
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.event.city}, {item.event.state}
                </p>
              </div>
            </div>
          </div>

          {item.event.rsvpDeadline && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock3 className="size-4" />
              Prazo para responder: {formatDateTime(item.event.rsvpDeadline)}
            </p>
          )}

          {requestStatus === "pending" && (
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-900">
              Seu pedido está aguardando aprovação do organizador.
            </p>
          )}

          <section aria-labelledby="guest-response-heading">
            <div className="mb-3">
              <h3
                className="font-heading text-lg font-semibold"
                id="guest-response-heading"
              >
                Sua resposta
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Escolha como está sua disponibilidade para o evento.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {choices.map(({ value, label, description, icon: Icon }) => {
                const selected = status === value;
                return (
                  <button
                    aria-pressed={selected}
                    className={`flex min-h-20 items-center gap-3 rounded-2xl border p-3 text-left transition ${
                      selected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                        : "border-border hover:border-primary/30"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                    disabled={!canEdit || saving}
                    key={value}
                    onClick={() => setStatus(value)}
                    type="button"
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Icon className="size-5" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">
                        {label}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {status === "confirmed" &&
            item.event.allowCompanions &&
            item.event.maxCompanionsPerGuest !== 0 && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <UsersRound className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-semibold">
                    Acompanhantes
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Não inclua você na contagem.
                  </p>
                </div>
              </div>
              <div
                aria-label="Quantidade de acompanhantes"
                className="flex items-center gap-3"
              >
                <button
                  aria-label="Diminuir acompanhantes"
                  className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={!canEdit || saving || companionCount === 0}
                  onClick={() =>
                    setCompanionCount((count) => Math.max(0, count - 1))
                  }
                  type="button"
                >
                  <Minus className="size-4" />
                </button>
                <output
                  aria-live="polite"
                  className="min-w-6 text-center text-base font-semibold"
                >
                  {companionCount}
                </output>
                <button
                  aria-label="Adicionar acompanhante"
                  className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={
                    !canEdit ||
                    saving ||
                    companionCount >=
                      (item.event.maxCompanionsPerGuest ??
                        Number.MAX_SAFE_INTEGER)
                  }
                  onClick={() => setCompanionCount((count) => count + 1)}
                  type="button"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          )}
          {status === "confirmed" && item.event.allowCompanions && companionCount > 0 && (
            <label className="grid gap-1 text-sm">
              Crianças entre os acompanhantes
              <input type="number" min={0} max={companionCount} step={1} disabled={!canEdit || saving} value={Math.min(childCompanionCount, companionCount)} className="rounded-lg border border-border bg-card p-2" onChange={(event) => { setChildCompanionCount(Math.max(0, Math.min(companionCount, Math.trunc(Number(event.target.value) || 0)))); }} />
              <small>{companionCount - Math.min(childCompanionCount, companionCount)} adulto(s) e {Math.min(childCompanionCount, companionCount)} criança(s) acompanhantes.</small>
            </label>
          )}
          {status === "confirmed" &&
            item.event.allowCompanions &&
            item.event.maxCompanionsPerGuest === 0 && (
              <p
                className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                role="alert"
              >
                Este evento não permite acompanhantes.
              </p>
            )}
          {status === "confirmed" &&
            item.event.allowCompanions &&
            item.event.maxCompanionsPerGuest != null &&
            item.event.maxCompanionsPerGuest > 0 &&
            companionCount >= item.event.maxCompanionsPerGuest && (
              <p
                className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                role="alert"
              >
                Você chegou ao limite de{" "}
                {item.event.maxCompanionsPerGuest} acompanhante(s) permitido(s)
                neste evento.
              </p>
            )}

          {!canEdit && (
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-900">
              {closed
                ? "O prazo de confirmação deste evento foi encerrado."
                : "O organizador desativou alterações de resposta para este evento."}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-border/70 pt-5 sm:flex-row sm:justify-end">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Fechar
            </Button>
            <Button
              disabled={!canEdit || !status || saving}
              onClick={() => void saveResponse()}
              type="button"
            >
              {saving ? "Salvando..." : "Salvar resposta"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
