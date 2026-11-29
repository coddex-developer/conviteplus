"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { EventCore } from "@/lib/event-management-types";
import { parseEventDateTime } from "@/lib/timezone";
import { toast } from "sonner";

const textFields = [
  { key: "eventName", label: "Nome do evento", type: "text", required: true },
  { key: "dateOfEvent", label: "Data", type: "date", required: true },
  { key: "timeOfEvent", label: "Horário", type: "time", required: true },
  { key: "addressOfEvent", label: "Endereço", type: "text", required: true },
  { key: "city", label: "Cidade", type: "text", required: true },
  { key: "state", label: "Estado", type: "text", required: true },
  { key: "image", label: "Link da imagem de capa", type: "url", required: false },
  { key: "locationUrl", label: "Link do Google Maps", type: "url", required: false },
] as const;

function toLocalDateTime(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

export function OrganizerEventForm({ initial }: { initial?: EventCore }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [companions, setCompanions] = useState(initial?.allowCompanions ?? false);
  const [policy, setPolicy] = useState(initial?.companionPolicy ?? "anyone");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cancelHref = initial ? `/organizador/eventos/${initial._id}` : "/organizador/eventos";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setPending(true);
    const data = new FormData(event.currentTarget);
    const deadline = String(data.get("rsvpDeadline") ?? "");
    const maximum = String(data.get("maxCompanionsPerGuest") ?? "");
    const [deadlineDate, deadlineTime] = deadline.split("T");
    const parsedDeadline = parseEventDateTime(deadlineDate, deadlineTime);
    if (deadline && !parsedDeadline) {
      setErrors({ rsvpDeadline: "Informe uma data e um horário válidos." });
      setPending(false);
      return;
    }
    const fields = {
      eventName: String(data.get("eventName") ?? ""),
      dateOfEvent: String(data.get("dateOfEvent") ?? ""),
      timeOfEvent: String(data.get("timeOfEvent") ?? ""),
      addressOfEvent: String(data.get("addressOfEvent") ?? ""),
      city: String(data.get("city") ?? ""),
      state: String(data.get("state") ?? ""),
      image: String(data.get("image") || "/images/logo.png"),
      locationUrl: String(data.get("locationUrl") ?? ""),
      rsvpDeadline: deadline === toLocalDateTime(initial?.rsvpDeadline) ? initial?.rsvpDeadline ?? null : parsedDeadline?.toISOString() ?? null,
      allowCompanions: companions,
      companionPolicy: policy,
      companionNotice: String(data.get("companionNotice") ?? ""),
      maxCompanionsPerGuest: companions && maximum ? Number(maximum) : null,
      allowOpenList: data.get("allowOpenList") === "on",
      allowRsvpChanges: data.get("allowRsvpChanges") === "on",
    };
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
        {textFields.map(({ key, label, type, required }) => {
          const id = `organizer-event-${key}`;
          const value = key === "image" && initial?.image === "/images/logo.png" ? "" : initial?.[key];
          return (
            <Field key={key} htmlFor={id} label={label} required={required} error={errors[key]}>
              <Input id={id} name={key} type={type} required={required} defaultValue={value ?? ""} aria-invalid={!!errors[key]} className="h-11" />
            </Field>
          );
        })}
        <Field htmlFor="organizer-event-deadline" label="Prazo para confirmar presença" hint="Horário de Brasília" error={errors.rsvpDeadline}>
          <Input id="organizer-event-deadline" name="rsvpDeadline" type="datetime-local" defaultValue={toLocalDateTime(initial?.rsvpDeadline)} className="h-11" />
        </Field>
        <div className="space-y-3 rounded-[1.25rem] border border-app-line bg-app-surface-muted/50 p-4 sm:col-span-2">
          <label className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name="allowOpenList" defaultChecked={initial?.allowOpenList ?? true} /> Receber pedidos no catálogo público</label>
          <label className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name="allowRsvpChanges" defaultChecked={initial?.allowRsvpChanges ?? true} /> Permitir mudança de resposta</label>
          <label className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" checked={companions} onChange={(event) => setCompanions(event.target.checked)} /> Permitir acompanhantes</label>
        </div>
        {companions && (
          <>
            <Field htmlFor="organizer-event-policy" label="Quem pode acompanhar">
              <Select id="organizer-event-policy" value={policy} onChange={(event) => setPolicy(event.target.value as typeof policy)} className="h-11">
                <option value="anyone">Qualquer pessoa</option><option value="family">Família</option>
                <option value="custom">Aviso personalizado</option><option value="none">Sem aviso</option>
              </Select>
            </Field>
            <Field htmlFor="organizer-event-companions" label="Limite de acompanhantes">
              <Input id="organizer-event-companions" name="maxCompanionsPerGuest" type="number" min={0} max={100}
                defaultValue={initial?.maxCompanionsPerGuest ?? ""} className="h-11" />
            </Field>
            {policy === "custom" && (
              <Field htmlFor="organizer-event-notice" label="Aviso para convidados" className="sm:col-span-2">
                <Textarea id="organizer-event-notice" name="companionNotice" required maxLength={2000} defaultValue={initial?.companionNotice ?? ""} />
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
