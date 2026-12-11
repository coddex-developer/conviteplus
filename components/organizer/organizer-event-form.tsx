"use client";
import { ControlInput } from "@/components/ui/controls";
import {TimePicker} from "@/components/ui/time-picker";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { MarkdownTextarea } from "@/components/ui/markdown-textarea";
import type { EventCore } from "@/lib/event-management-types";
import { parseEventDateTime } from "@/lib/timezone";
import { toast } from "sonner";
import { DatePicker } from "@/components/ui/date-picker";
import { localDateTimeValue, validateEventSchedule } from "@/lib/event-schedule";
import { dateStringInTimeZone } from "@/lib/timezone";

const textFields = [
  { key: "eventName", label: "Nome do evento", type: "text", required: true },
  { key: "addressOfEvent", label: "Endereço", type: "text", required: true },
  { key: "city", label: "Cidade", type: "text", required: true },
  { key: "state", label: "Estado", type: "text", required: true },
  { key: "image", label: "Link da imagem de capa", type: "url", required: false },
  { key: "locationUrl", label: "Link do Google Maps", type: "url", required: false },
] as const;

export function OrganizerEventForm({ initial }: { initial?: EventCore }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [companions, setCompanions] = useState(initial?.allowCompanions ?? false);
  const [policy, setPolicy] = useState(initial?.companionPolicy ?? "anyone");
  const [companionNotice, setCompanionNotice] = useState(initial?.companionNotice ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cancelHref = initial ? `/organizador/eventos/${initial._id}` : "/organizador/eventos";
  const initialDeadline = localDateTimeValue(initial?.rsvpDeadline);
  const [eventDate, setEventDate] = useState(initial?.dateOfEvent ?? "");
  const [eventTime, setEventTime] = useState(initial?.timeOfEvent ?? "");
  const [deadlineDate, setDeadlineDate] = useState(initialDeadline.slice(0, 10));
  const [deadlineTime, setDeadlineTime] = useState(initialDeadline.slice(11, 16));
  const today = dateStringInTimeZone();
  const currentTime = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setPending(true);
    const data = new FormData(event.currentTarget);
    const deadline = deadlineDate && deadlineTime
      ? `${deadlineDate}T${deadlineTime}`
      : "";
    const maximum = String(data.get("maxCompanionsPerGuest") ?? "");
    if (deadlineDate && !deadlineTime) {
      setErrors({ rsvpDeadline: "Informe também o horário-limite de confirmação." });
      setPending(false);
      return;
    }
    const parsedDeadline = parseEventDateTime(deadlineDate, deadlineTime);
    if (deadline && !parsedDeadline) {
      setErrors({ rsvpDeadline: "Informe uma data e um horário válidos." });
      setPending(false);
      return;
    }
    const fields = {
      eventName: String(data.get("eventName") ?? ""),
      dateOfEvent: eventDate,
      timeOfEvent: eventTime,
      addressOfEvent: String(data.get("addressOfEvent") ?? ""),
      city: String(data.get("city") ?? ""),
      state: String(data.get("state") ?? ""),
      image: String(data.get("image") || "/images/logo.png"),
      locationUrl: String(data.get("locationUrl") ?? ""),
      rsvpDeadline: deadline === initialDeadline ? initial?.rsvpDeadline ?? null : parsedDeadline?.toISOString() ?? null,
      allowCompanions: companions,
      companionPolicy: policy,
      companionNotice: String(data.get("companionNotice") ?? ""),
      maxCompanionsPerGuest: companions && maximum ? Math.max(0, Number(maximum) - 1) : null,
      allowOpenList: data.get("allowOpenList") === "on",
      allowRsvpChanges: data.get("allowRsvpChanges") === "on",
    };
    const scheduleIssue = validateEventSchedule(
      {
        dateOfEvent: fields.dateOfEvent,
        timeOfEvent: fields.timeOfEvent,
        rsvpDeadline: fields.rsvpDeadline,
      },
      {
        previous: initial ? {
          dateOfEvent: initial.dateOfEvent,
          timeOfEvent: initial.timeOfEvent,
          rsvpDeadline: initial.rsvpDeadline,
        } : undefined,
      },
    );
    if (scheduleIssue) {
      setErrors({ [scheduleIssue.field]: scheduleIssue.message });
      setPending(false);
      return;
    }
    const payload = initial
      ? Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== initial[key as keyof EventCore]))
      : fields;
    if (initial && !Object.keys(payload).length) {
      toast.info("Nenhuma alteração para salvar.");
      setPending(false);
      return;
    }
    try {
      const response = await fetch(initial ? `/api/organizador/eventos/${initial._id}` : "/api/organizador/eventos", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { event?: EventCore; message?: string; issues?: { path: unknown[]; message: string }[] };
      if (response.status === 401) { router.replace("/entrar"); return; }
      if (!response.ok || !result.event) {
        setErrors(Object.fromEntries((result.issues ?? []).map(({ path, message }) => [String(path[0]), message])));
        throw new Error(result.message ?? "Não foi possível salvar.");
      }
      toast.success(initial ? "Evento atualizado" : "Rascunho criado");
      router.replace(`/organizador/eventos/${result.event._id}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs sm:p-7">
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <Field label="Data" htmlFor="organizer-event-date" required error={errors.dateOfEvent}>
          <DatePicker
            id="organizer-event-date"
            invalid={Boolean(errors.dateOfEvent)}
            label="Escolha a data do evento"
            min={today}
            name="dateOfEvent"
            onChange={(value) => {
              setEventDate(value);
              const eventAt = parseEventDateTime(value, eventTime);
              const deadlineAt = parseEventDateTime(deadlineDate, deadlineTime);
              if (eventAt && deadlineAt && deadlineAt > eventAt) {
                setDeadlineDate("");
                setDeadlineTime("");
                toast.info("O prazo de confirmação foi removido porque ficou depois da nova data.");
              }
            }}
            required
            value={eventDate}
          />
        </Field>
        <Field label="Horário" htmlFor="organizer-event-time" required error={errors.timeOfEvent}>
          <TimePicker
            aria-invalid={Boolean(errors.timeOfEvent)}
            className="h-11"
            id="organizer-event-time"
            min={eventDate === today ? currentTime : undefined}
            name="timeOfEvent"
            onValueChange={(time) => {
              setEventTime(time);
              const eventAt = parseEventDateTime(eventDate, time);
              const deadlineAt = parseEventDateTime(deadlineDate, deadlineTime);
              if (eventAt && deadlineAt && deadlineAt > eventAt) {
                setDeadlineDate("");
                setDeadlineTime("");
                toast.info("O prazo de confirmação foi removido porque ficou depois do novo horário.");
              }
            }}
            required
            value={eventTime}
          />
        </Field>
        {textFields.map(({ key, label, type, required }) => {
          const id = `organizer-event-${key}`;
          const value = key === "image" && initial?.image === "/images/logo.png" ? "" : initial?.[key];
          return (
            <Field key={key} htmlFor={id} label={label} required={required} error={errors[key]}>
              <Input id={id} name={key} type={type} required={required} defaultValue={value ?? ""} aria-invalid={!!errors[key]} className="h-11" />
            </Field>
          );
        })}
        <Field
          error={errors.rsvpDeadline}
          htmlFor="organizer-event-deadline-date"
          label="Prazo para confirmar presença"
          hint="A data-limite não pode ultrapassar o início do evento."
        >
          <DatePicker
            allowClear
            disabled={!eventDate}
            id="organizer-event-deadline-date"
            invalid={Boolean(errors.rsvpDeadline)}
            label="Escolha a data-limite de confirmação"
            max={eventDate || undefined}
            min={today}
            name="rsvpDeadlineDate"
            onChange={(value) => {
              setDeadlineDate(value);
              if (!value) setDeadlineTime("");
              else if (!deadlineTime) setDeadlineTime(eventTime || "18:00");
            }}
            placeholder="Sem prazo definido"
            value={deadlineDate}
          />
        </Field>
        <Field htmlFor="organizer-event-deadline-time" label="Horário-limite">
          <TimePicker
            aria-invalid={Boolean(errors.rsvpDeadline)}
            className="h-11"
            disabled={!deadlineDate}
            id="organizer-event-deadline-time"
            max={deadlineDate === eventDate ? eventTime || undefined : undefined}
            min={deadlineDate === today ? currentTime : undefined}
            name="rsvpDeadlineTime"
            onValueChange={setDeadlineTime}
            value={deadlineTime}
          />
        </Field>
        <div className="space-y-3 rounded-[1.25rem] border border-app-line bg-app-surface-muted/50 p-4 sm:col-span-2">
          <label className="flex min-h-8 items-center gap-2 text-sm"><ControlInput type="checkbox" name="allowOpenList" defaultChecked={initial?.allowOpenList ?? true} /> Receber pedidos no catálogo público</label>
          <label className="flex min-h-8 items-center gap-2 text-sm"><ControlInput type="checkbox" name="allowRsvpChanges" defaultChecked={initial?.allowRsvpChanges ?? true} /> Permitir mudança de resposta</label>
          <label className="flex min-h-8 items-center gap-2 text-sm"><ControlInput type="checkbox" checked={companions} onChange={(event) => setCompanions(event.target.checked)} /> Permitir acompanhantes</label>
        </div>
        {companions && (
          <>
            <Field htmlFor="organizer-event-policy" label="Quem pode acompanhar">
              <Select id="organizer-event-policy" value={policy} onChange={(event) => setPolicy(event.target.value as typeof policy)} className="h-11">
                <option value="anyone">Qualquer pessoa</option><option value="family">Família</option>
                <option value="custom">Aviso personalizado</option><option value="none">Sem aviso</option>
              </Select>
            </Field>
            <Field htmlFor="organizer-event-companions" label="Limite total de pessoas (incluindo o convidado)" hint="Adultos e crianças compartilham o limite. Deixe vazio para não limitar.">
              <Input id="organizer-event-companions" name="maxCompanionsPerGuest" type="number" min={1} max={101}
                defaultValue={initial?.maxCompanionsPerGuest == null ? "" : initial.maxCompanionsPerGuest + 1} className="h-11" />
            </Field>
            {policy === "custom" && (
              <Field htmlFor="organizer-event-notice" label="Aviso para convidados" className="sm:col-span-2">
                <MarkdownTextarea id="organizer-event-notice" name="companionNotice" label="Aviso para convidados" hideLabel required maxLength={2000} value={companionNotice} onChange={setCompanionNotice} disabled={pending} />
              </Field>
            )}
          </>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Salvando…" : initial ? "Salvar alterações" : "Criar rascunho"}</Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "ghost", className: "min-h-11" })}>Cancelar</Link>
      </div>
    </form>
  );
}
