
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

type Option = { id: string; name: string };
type Payload = Record<string, string | number | boolean>;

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

export function PlanForm() {
  const { pending, send } = useBillingChange("planos");
  const [kind, setKind] = useState("manual");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await send({ action: "create", name: String(data.get("name")), description: String(data.get("description")),
      priceCents: moneyToCents(data.get("price")), periodDays: kind === "manual" ? Number(data.get("days")) : 30, maxActiveEvents: Number(data.get("limit")),
      purchaseKind: kind,
      ...(kind === "package" ? { creditValidityDays: Number(data.get("creditDays")), publicationPeriodDays: Number(data.get("publicationDays")) } : {}),
      ...(kind !== "manual" ? { peoplePerEvent: Number(data.get("people")) } : {}) },
    "Plano criado")) { form.reset(); setKind("manual"); }
  }
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
    <Field label="Nome" htmlFor="plan-name" required className="sm:col-span-3"><Input id="plan-name" name="name" required minLength={2} maxLength={100} /></Field>
    <Field label="Descrição" htmlFor="plan-description" className="sm:col-span-3"><Textarea id="plan-description" name="description" maxLength={400} /></Field>
    <Field label="Modalidade" htmlFor="plan-kind" required><Select id="plan-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
      <option value="manual">Ativação manual</option><option value="monthly">Assinatura mensal</option><option value="package">Pacote avulso</option>
    </Select></Field>
    <Field label="Preço (R$)" htmlFor="plan-price" required><Input id="plan-price" name="price" type="number" step="0.01" min={kind === "manual" ? 0 : 0.01} max={100000} required /></Field>
    {kind === "manual" && <Field label="Período em dias" htmlFor="plan-days" required>
      <Input id="plan-days" name="days" type="number" min={1} max={3660} defaultValue={30} required />
    </Field>}
    {kind === "package" && <>
      <Field label="Validade dos créditos" htmlFor="plan-credit-days" required>
        <Input id="plan-credit-days" name="creditDays" type="number" min={1} max={3660} defaultValue={30} required />
      </Field>
      <Field label="Validade da publicação" htmlFor="plan-publication-days" required>
        <Input id="plan-publication-days" name="publicationDays" type="number" min={1} max={3660} defaultValue={30} required />
      </Field>
    </>}
    <Field label={kind === "package" ? "Créditos de publicação" : "Limite de eventos ativos"} htmlFor="plan-limit" required><Input id="plan-limit" name="limit" type="number" min={1} max={10000} required /></Field>
    {kind !== "manual" && <Field label="Pessoas por evento" htmlFor="plan-people" required><Input id="plan-people" name="people" type="number" min={1} max={100000} required /></Field>}
    <div className="sm:col-span-3"><Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Criar plano"}</Button></div>
  </form>;
}

export function PlanAvailability({ id, available }: { id: string; available: boolean }) {
  const { pending, send } = useBillingChange("planos");
  return <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => {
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
