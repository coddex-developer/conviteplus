"use client";
import { SchedulePicker } from "@/components/ui/schedule-picker";

import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";

type Option = { id: string; name: string };
type Payload = Record<string, string | number | boolean | null | string[]>;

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
  benefits?: string[];
  priceCents: number;
  periodDays: number;
  maxActiveEvents: number | null;
  purchaseKind: "manual" | "monthly" | "package";
  peoplePerEvent?: number;
  creditValidityDays?: number | null;
  publicationPeriodDays?: number;
};

export function PlanEditor({ plan, modality }: { plan?: EditablePlan; modality?: "monthly" | "package" }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const { pending, send } = useBillingChange("planos");
  const title = plan ? "Editar plano" : modality === "package" ? "Novo pacote avulso" : "Novo plano mensal";

  async function save(fields: Payload) {
    const target: Payload = plan ? { action: "update", id: plan.id } : { action: "create" };
    if (await send({ ...fields, ...target }, plan ? "Plano atualizado" : "Plano criado")) setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <div ref={triggerRef} className="inline-flex"><DialogTrigger render={<Button variant={plan ? "outline" : "default"} size={plan ? "default" : "lg"} />}>
        {plan ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {plan ? "Editar" : title}
        {plan && <span className="sr-only"> {plan.name}</span>}
      </DialogTrigger></div>
      {!plan && <ContextualAction anchor={triggerRef} label={title} onClick={() => setOpen(true)} hidden={open} />}
      <DialogContent showCloseButton={false} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {plan ? "As novas condições valem para futuras compras e ativações." : "Defina o preço, a modalidade e os limites da oferta."}
          </DialogDescription>
        </DialogHeader>
        {open && <PlanForm plan={plan} modality={modality} pending={pending} onSave={save} onCancel={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function PlanForm({ plan, modality, pending, onSave, onCancel }: {
  plan?: EditablePlan;
  modality?: "monthly" | "package";
  pending: boolean;
  onSave: (fields: Payload) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const kind = plan?.purchaseKind ?? modality ?? "monthly";
  const [unlimited, setUnlimited] = useState(plan?.purchaseKind === "monthly" && plan.maxActiveEvents === null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const people = data.get("people");
    await onSave({
      name: String(data.get("name")),
      description: String(data.get("description")),
      benefits: String(data.get("benefits") ?? "").split(/\r?\n/).map(line => line.trim()).filter(Boolean),
      priceCents: moneyToCents(data.get("price")),
      periodDays: kind === "manual" ? Number(data.get("days")) : 30,
      maxActiveEvents: kind === "monthly" && unlimited ? null : Number(data.get("limit")),
      purchaseKind: kind,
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
      <Field label="Vantagens adicionais" htmlFor={`${id}-benefits`} className="sm:col-span-2">
        <Textarea id={`${id}-benefits`} name="benefits" defaultValue={plan?.benefits?.join("\n")} placeholder="Uma vantagem por linha" maxLength={1691} />
        <p className="mt-1 text-xs text-app-ink-muted">Até 12 vantagens de 140 caracteres. Os limites e a validade já são exibidos automaticamente.</p>
      </Field>
      <p className="sm:col-span-2 text-sm font-semibold">{kind === "monthly" ? "Assinatura mensal" : kind === "package" ? "Pacote avulso" : "Ativação administrativa legada"}</p>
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
        <p className="sm:col-span-2 rounded-app-lg bg-app-brand-soft px-3 py-2 text-sm text-app-brand-ink">Os créditos deste pacote não expiram. Eles permanecem disponíveis até serem consumidos. A publicação não tem prazo financeiro de validade.</p>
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
  const [open, setOpen] = useState(false);
  const title = available ? "Retirar da oferta" : "Disponibilizar";
  return <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
    <DialogTrigger render={<Button type="button" variant="ghost" disabled={pending} />}>{title}</DialogTrigger>
    <DialogContent showCloseButton={!pending}>
      <DialogHeader><DialogTitle>{title}?</DialogTitle><DialogDescription>{available ? "A oferta deixará de estar disponível para novas compras e ativações. As existentes serão preservadas." : "A oferta ficará disponível para novas compras e ativações."}</DialogDescription></DialogHeader>
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button><Button type="button" disabled={pending} onClick={async () => { if (await send({ action: "availability", id, available: !available }, available ? "Plano retirado" : "Plano disponível")) setOpen(false); }}>{pending ? "Salvando…" : "Confirmar"}</Button></div>
    </DialogContent>
  </Dialog>;
}

export function SubscriptionForm({ organizations, plans }: { organizations: Option[]; plans: Option[] }) {
  const { pending, send } = useBillingChange("assinaturas");
  const [confirming, setConfirming] = useState(false);
  const [action, setAction] = useState("grant");
  const [submission, setSubmission] = useState<{ key: string; nonce: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (pending) return;
    if (!confirming) { setConfirming(true); return; }
    const data = new FormData(form);
    const fields = { action, organizationId: String(data.get("organizationId")), reason: String(data.get("reason")),
      ...(action === "grant" ? { planId: String(data.get("planId")) } : {}) };
    const key = JSON.stringify(fields);
    const nonce = submission?.key === key ? submission.nonce : crypto.randomUUID();
    setSubmission({ key, nonce });
    if (await send({ ...fields, nonce }, action === "grant" ? "Assinatura atualizada" : "Assinatura revogada")) {
      setSubmission(null);
      form.reset();
      setConfirming(false);
    }
  }
  return <form onSubmit={submit} className="space-y-4">
    <fieldset className={confirming ? "hidden" : "grid gap-3 sm:grid-cols-2"}>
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
    <Field label="Motivo" htmlFor="subscription-reason" required={action === "revoke"} className="sm:col-span-2"><Input id="subscription-reason" name="reason" required={action === "revoke"} minLength={action === "revoke" ? 3 : undefined} maxLength={300} /></Field>
    </fieldset>
    {confirming && <p role="status" className="rounded-app-lg border border-app-line p-3 text-sm">{action === "revoke" ? "Confirme a revogação dos benefícios da assinatura selecionada." : "Confirme a ativação ou renovação administrativa sem gerar nova cobrança."}</p>}
    <div className="flex flex-wrap justify-end gap-2">{confirming && <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirming(false)}>Voltar</Button>}<Button type="submit" variant={confirming && action === "revoke" ? "destructive" : "default"} disabled={pending}>{pending ? "Salvando…" : confirming ? "Confirmar alteração" : "Revisar alteração"}</Button></div>
  </form>;
}

export function PaymentForm({ organizations }: { organizations: Option[] }) {
  const [receivedAt,setReceivedAt]=useState("");
  const { pending, send } = useBillingChange("pagamentos");
  const [confirming, setConfirming] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (pending) return;
    if (!confirming) { setConfirming(true); return; }
    const data = new FormData(form);
    if (await send({ organizationId: String(data.get("organizationId")), reference: String(data.get("reference")),
      amountCents: moneyToCents(data.get("amount")), receivedAt: String(data.get("receivedAt")) }, "Pagamento registrado")) { form.reset(); setReceivedAt(""); setConfirming(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <fieldset className={confirming ? "hidden" : "grid gap-3 sm:grid-cols-2"}>
    <OrganizationField options={organizations} />
    <Field label="Referência da transação" htmlFor="payment-reference" required><Input id="payment-reference" name="reference" required minLength={3} maxLength={120} /></Field>
    <Field label="Valor recebido (R$)" htmlFor="payment-amount" required><Input id="payment-amount" name="amount" type="number" step="0.01" min="0.01" max={100000} required /></Field>
    <Field label="Data de recebimento" htmlFor="payment-date" required><SchedulePicker id="payment-date" name="receivedAt" label="Data de recebimento" required value={receivedAt} onChange={setReceivedAt}/></Field>
    </fieldset>
    {confirming && <p role="status" className="rounded-app-lg border border-app-line p-3 text-sm">Confirme que o valor foi efetivamente recebido. Esta ação registra o recebimento, não aprova um pedido do Mercado Pago.</p>}
    <div className="flex flex-wrap justify-end gap-2">{confirming && <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirming(false)}>Voltar</Button>}<Button type="submit" disabled={pending}>{pending ? "Registrando…" : confirming ? "Confirmar recebimento" : "Revisar pagamento"}</Button></div>
  </form>;
}

export function BillingFormPanel({ title, children, floating = false, description = "Preencha os dados para continuar." }: { title: string; children: ReactNode; floating?: boolean; description?: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  return <Dialog open={open} onOpenChange={setOpen}>
    <div ref={triggerRef} className="inline-flex max-w-full"><DialogTrigger render={<Button type="button" variant={floating ? "default" : "outline"} />}>{title}</DialogTrigger></div>
    {floating && <ContextualAction anchor={triggerRef} label={title} onClick={() => setOpen(true)} hidden={open} />}
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}

export function ContextualAction({ anchor, label, onClick, hidden }: { anchor: RefObject<HTMLDivElement | null>; label: string; onClick: () => void; hidden: boolean }) {
  const [above, setAbove] = useState(false);
  useEffect(() => {
    const element = anchor.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      setAbove(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0));
    }, { rootMargin: "-80px 0px 0px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [anchor]);
  const visible = above && !hidden;
  return <>
    <div className={`fixed right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 max-w-[calc(100%-2rem)] transition-[transform,opacity,visibility] duration-300 motion-reduce:transition-none lg:bottom-6 ${visible ? "translate-y-0 opacity-100 visible" : "translate-y-8 opacity-0 invisible pointer-events-none"}`}>
      <Button type="button" size="lg" onClick={onClick} tabIndex={visible ? 0 : -1} className="max-w-full shadow-app-lg"><Plus aria-hidden="true" /><span className="truncate">{label}</span></Button>
    </div>
  </>;
}

export function PlanDelete({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { pending, send } = useBillingChange("planos");
  return <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
    <DialogTrigger render={<Button type="button" variant="outline" />}>Excluir<span className="sr-only"> {name}</span></DialogTrigger>
    <DialogContent showCloseButton={false}>
      <DialogHeader><DialogTitle>Excluir oferta?</DialogTitle><DialogDescription>{name} será removido do catálogo. Compras, créditos, assinaturas e registros anteriores serão preservados.</DialogDescription></DialogHeader>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button>
        <Button type="button" disabled={pending} onClick={async () => { if (await send({ action: "delete", id }, "Oferta excluída")) setOpen(false); }}>{pending ? "Excluindo…" : "Confirmar exclusão"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
