
"use client";

import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

type Option = { id: string; name: string };
type Payload = Record<string, string | number | boolean | null>;

function useBillingChange(endpoint: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function send(payload: Payload, success: string) {
    setPending(true);
    try {
      const result = await fetch(`/api/admin/${endpoint}`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!result.ok) throw new Error((await result.json()).message);
      toast.success(success);
      router.refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
      return false;
    } finally {
      setPending(false);
    }
  }
  return { pending, send };
}

function moneyToCents(value: FormDataEntryValue | null) {
  return Math.round(Number(String(value ?? "").replace(",", ".")) * 100);
}

function OrganizationField({ options }: { options: Option[] }) {
  return <Field label="Organização" htmlFor="billing-organization" required>
    <Select id="billing-organization" name="organizationId" required defaultValue="">
      <option value="" disabled>Selecione uma organização</option>
      {options.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.id.slice(-6)}</option>)}
    </Select>
  </Field>;
}

type EditablePlan = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  periodDays: number;
  maxActiveEvents: number | null;
  purchaseKind: "manual" | "monthly" | "package";
  peoplePerEvent?: number;
  creditValidityDays?: number | null;
  publicationPeriodDays?: number;
};

export function PlanEditor({ plan }: { plan?: EditablePlan }) {
  const [open, setOpen] = useState(false);
  const { pending, send } = useBillingChange("planos");
  const title = plan ? "Editar plano" : "Novo plano";

  async function save(fields: Payload) {
    const target: Payload = plan ? { action: "update", id: plan.id } : { action: "create" };
    if (await send({ ...fields, ...target }, plan ? "Plano atualizado" : "Plano criado")) setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <DialogTrigger render={<Button variant={plan ? "outline" : "default"} size={plan ? "default" : "lg"} />}>
        {plan ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {plan ? "Editar" : title}
        {plan && <span className="sr-only"> {plan.name}</span>}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {plan ? "As novas condições valem para futuras compras e ativações." : "Defina o preço, a modalidade e os limites da oferta."}
          </DialogDescription>
        </DialogHeader>
        {open && <PlanForm plan={plan} pending={pending} onSave={save} onCancel={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function PlanForm({ plan, pending, onSave, onCancel }: {
  plan?: EditablePlan;
  pending: boolean;
  onSave: (fields: Payload) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<EditablePlan["purchaseKind"]>(plan?.purchaseKind ?? "manual");
  const [unlimited, setUnlimited] = useState(plan?.purchaseKind === "monthly" && plan.maxActiveEvents === null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const people = data.get("people");
    await onSave({
      name: String(data.get("name")),
      description: String(data.get("description")),
      priceCents: moneyToCents(data.get("price")),
      periodDays: kind === "manual" ? Number(data.get("days")) : 30,
      maxActiveEvents: kind === "monthly" && unlimited ? null : Number(data.get("limit")),
      purchaseKind: kind,
      ...(kind === "package" ? { publicationPeriodDays: Number(data.get("publicationDays")) } : {}),
      ...(people ? { peoplePerEvent: Number(people) } : {}),
    });
  }

  return <form onSubmit={submit}>
    <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome" htmlFor={`${id}-name`} required className="sm:col-span-2">
        <Input id={`${id}-name`} name="name" defaultValue={plan?.name} required minLength={2} maxLength={100} />
      </Field>
      <Field label="Descrição" htmlFor={`${id}-description`} className="sm:col-span-2">
        <Textarea id={`${id}-description`} name="description" defaultValue={plan?.description} maxLength={400} />
      </Field>
      <Field
        label="Modalidade"
        htmlFor={`${id}-kind`}
        hint={kind === "monthly" ? "Cobrança recorrente e limite de eventos ativos." :
          kind === "package" ? "Compra única de créditos de publicação." : "Ativação pela administração."}
        required
      >
        <Select id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value as EditablePlan["purchaseKind"])}>
          <option value="manual">Ativação manual</option>
          <option value="monthly">Assinatura mensal</option>
          <option value="package">Pacote avulso</option>
        </Select>
      </Field>
      <Field label="Preço (R$)" htmlFor={`${id}-price`} required>
        <Input id={`${id}-price`} name="price" type="number" step="0.01" min={kind === "manual" ? 0 : 0.01} max={100000} defaultValue={plan ? plan.priceCents / 100 : undefined} required />
      </Field>
      {kind === "monthly" && <Field label="Limite de eventos ativos" htmlFor={`${id}-limit-type`}>
        <Select id={`${id}-limit-type`} value={unlimited ? "unlimited" : "limited"} onChange={(event) => setUnlimited(event.target.value === "unlimited")}>
          <option value="limited">Definir quantidade</option><option value="unlimited">Ilimitado</option>
        </Select>
      </Field>}
      {(kind !== "monthly" || !unlimited) && <Field label={kind === "package" ? "Créditos de publicação" : "Quantidade de eventos ativos"} htmlFor={`${id}-limit`} required>
        <Input id={`${id}-limit`} name="limit" type="number" min={1} max={10000} defaultValue={plan?.maxActiveEvents ?? undefined} required />
      </Field>}
      <Field label="Pessoas por evento" htmlFor={`${id}-people`} required={kind !== "manual"}>
        <Input id={`${id}-people`} name="people" type="number" min={1} max={100000} defaultValue={plan?.peoplePerEvent} required={kind !== "manual"} />
      </Field>
      {kind === "manual" && <Field label="Período (dias)" htmlFor={`${id}-days`} required>
        <Input id={`${id}-days`} name="days" type="number" min={1} max={3660} defaultValue={plan?.purchaseKind === "manual" ? plan.periodDays : 30} required />
      </Field>}
      {kind === "package" && <>
        <p className="sm:col-span-2 rounded-app-lg bg-app-brand-soft px-3 py-2 text-sm text-app-brand-ink">Os créditos deste pacote não expiram. Eles permanecem disponíveis até serem consumidos.</p>
        <Field label="Validade da publicação (dias)" htmlFor={`${id}-publication-days`} required>
          <Input id={`${id}-publication-days`} name="publicationDays" type="number" min={1} max={3660} defaultValue={plan?.publicationPeriodDays ?? 30} required />
        </Field>
      </>}
    </fieldset>
    <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-app-line pt-4">
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>Cancelar</Button>
      <Button type="submit" disabled={pending}>{pending ? "Salvando…" : plan ? "Salvar alterações" : "Criar plano"}</Button>
    </div>
  </form>;
}

export function PlanAvailability({ id, available }: { id: string; available: boolean }) {
  const { pending, send } = useBillingChange("planos");
  return <Button type="button" variant="ghost" disabled={pending} onClick={() => {
    if (!available || window.confirm("Retirar o plano de novas ativações?")) {
      void send({ action: "availability", id, available: !available }, available ? "Plano retirado" : "Plano disponível");
    }
  }}>{pending ? "Salvando…" : available ? "Retirar da oferta" : "Disponibilizar"}</Button>;
}

export function SubscriptionForm({ organizations, plans }: { organizations: Option[]; plans: Option[] }) {
  const { pending, send } = useBillingChange("assinaturas");
  const [action, setAction] = useState("grant");
  const [submission, setSubmission] = useState<{ key: string; nonce: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!window.confirm(action === "grant" ? "Confirmar a ativação ou renovação?" : "Revogar a assinatura selecionada?")) return;
    const data = new FormData(form);
    const fields = { action, organizationId: String(data.get("organizationId")), reason: String(data.get("reason")),
      ...(action === "grant" ? { planId: String(data.get("planId")) } : {}) };
    const key = JSON.stringify(fields);
    const nonce = submission?.key === key ? submission.nonce : crypto.randomUUID();
    setSubmission({ key, nonce });
    if (await send({ ...fields, nonce }, action === "grant" ? "Assinatura atualizada" : "Assinatura revogada")) {
      setSubmission(null);
      form.reset();
    }
  }
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    <OrganizationField options={organizations} />
    <Field label="Ação" htmlFor="subscription-action"><Select id="subscription-action" value={action} onChange={(event) => setAction(event.target.value)}>
      <option value="grant">Ativar ou renovar</option><option value="revoke">Revogar</option>
    </Select></Field>
    {action === "grant" && <Field label="Plano disponível" htmlFor="subscription-plan" required>
      <Select id="subscription-plan" name="planId" defaultValue="" required>
        <option value="" disabled>Selecione um plano</option>
        {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
      </Select>
    </Field>}
    <Field label="Motivo" htmlFor="subscription-reason" required className="sm:col-span-2"><Input id="subscription-reason" name="reason" required minLength={3} maxLength={300} /></Field>
    <div><Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Confirmar alteração"}</Button></div>
  </form>;
}

export function PaymentForm({ organizations }: { organizations: Option[] }) {
  const { pending, send } = useBillingChange("pagamentos");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!window.confirm("Confirmar que o pagamento já foi recebido?")) return;
    const data = new FormData(form);
    if (await send({ organizationId: String(data.get("organizationId")), reference: String(data.get("reference")),
      amountCents: moneyToCents(data.get("amount")), receivedAt: String(data.get("receivedAt")) }, "Pagamento registrado")) form.reset();
  }
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    <OrganizationField options={organizations} />
    <Field label="Referência da transação" htmlFor="payment-reference" required><Input id="payment-reference" name="reference" required minLength={3} maxLength={120} /></Field>
    <Field label="Valor recebido (R$)" htmlFor="payment-amount" required><Input id="payment-amount" name="amount" type="number" step="0.01" min="0.01" max={100000} required /></Field>
    <Field label="Data de recebimento" htmlFor="payment-date" required><Input id="payment-date" name="receivedAt" type="date" required /></Field>
    <div><Button type="submit" disabled={pending}>{pending ? "Registrando…" : "Registrar pagamento"}</Button></div>
  </form>;
}

export function BillingFormPanel({ title, children }: { title: string; children: ReactNode }) {
  return <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
    <summary className="cursor-pointer font-heading text-base font-semibold">{title}</summary>
    <div className="mt-4">{children}</div>
  </details>;
}
