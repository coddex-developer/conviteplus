"use client";

import { ControlInput, ControlSelect } from "@/components/ui/controls";
import { FormEvent, useState } from "react";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { GuestStatus, ManagedGuest } from "@/lib/event-management-types";
import { toast } from "sonner";

type Props = {
  eventId: string;
  guest: ManagedGuest;
  allowCompanions: boolean;
  maxCompanionsPerGuest?: number | null;
  onCancel: () => void;
  onSaved: () => void;
  organizer?: boolean;
};

const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

const statusOptions: { value: GuestStatus; label: string }[] = [
  { value: "pending", label: "Pendente" },
  { value: "confirmed", label: "Confirmado" },
  { value: "maybe", label: "Talvez" },
  { value: "declined", label: "Não vai" },
];

export function EditGuestForm({
  eventId,
  guest,
  allowCompanions,
  maxCompanionsPerGuest,
  onCancel,
  onSaved,
  organizer = false,
}: Props) {
  const [name, setName] = useState(guest.name);
  const [phone, setPhone] = useState(guest.phone);
  const [status, setStatus] = useState<GuestStatus>(guest.status);
  const [companionCount, setCompanionCount] = useState(guest.companionCount);
  const [saving, setSaving] = useState(false);

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setSaving(true);
    const payload = guest.legacy
      ? { name }
      : {
          name,
          phone,
          status,
          companionCount:
            allowCompanions && status === "confirmed" ? companionCount : 0,
        };

    try {
      const response = await fetch(
        organizer
          ? `/api/organizador/eventos/${eventId}/convidados?convidado=${encodeURIComponent(guest._id)}`
          : `/api/dashboard/events/${eventId}/guests/${guest._id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(organizer
            ? { name, phone: phone || null, status }
            : payload),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível atualizar o convidado.");
      }

      toast.success("Convidado atualizado");
      onSaved();
    } catch (error) {
      toast.error("Erro ao atualizar convidado", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="block space-y-2 text-sm font-medium">
        Nome completo
        <ControlInput
          autoComplete="name"
          className={inputClass}
          onChange={(event) => setName(event.target.value)}
          required
          value={name}
        />
      </label>

      {!guest.legacy && (
        <>
          <label className="block space-y-2 text-sm font-medium">
            Telefone com DDD
            <BrazilianPhoneInput
              autoComplete="tel"
              className={inputClass}
              onChange={setPhone}
              required
              value={phone}
            />
          </label>

          <label className="block space-y-2 text-sm font-medium">
            Status da resposta
            <ControlSelect
              className={inputClass}
              onChange={(event) =>
                setStatus(event.target.value as GuestStatus)
              }
              value={status}
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </ControlSelect>
          </label>

          {allowCompanions && status === "confirmed" && (
            <label className="block space-y-2 text-sm font-medium">
              Acompanhantes
              <ControlInput
                className={inputClass}
                min={0}
                max={maxCompanionsPerGuest ?? Number.MAX_SAFE_INTEGER}
                onChange={(event) =>
                  setCompanionCount(Number(event.target.value))
                }
                type="number"
                value={companionCount}
              />
              {maxCompanionsPerGuest === 0 ? (
                <span className="block rounded-lg bg-app-warning/10 p-2 text-xs text-app-warning-ink" role="alert">
                  Este evento não permite acompanhantes.
                </span>
              ) : maxCompanionsPerGuest != null &&
                maxCompanionsPerGuest > 0 &&
                companionCount >= maxCompanionsPerGuest ? (
                <span className="block rounded-lg bg-app-warning/10 p-2 text-xs text-app-warning-ink" role="alert">
                  Limite total de {maxCompanionsPerGuest + 1} pessoa(s) atingido, incluindo o convidado principal.
                </span>
              ) : null}
            </label>
          )}
        </>
      )}

      <DialogFooter>
        <Button onClick={onCancel} type="button" variant="outline">
          Cancelar
        </Button>
        <Button disabled={saving} type="submit">
          {saving ? "Salvando..." : "Salvar alterações"}
        </Button>
      </DialogFooter>
    </form>
  );
}
