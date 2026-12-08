"use client";

import { ControlTextarea } from "@/components/ui/controls";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Ban, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Props = {
  kind: "organizer" | "guest";
  id: string;
  name: string;
  email: string;
  phone?: string;
  active: boolean;
};

export function AdminAccountManager(props: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [accessReason, setAccessReason] = useState("");
  const [active, setActive] = useState(props.active);
  const base = `/api/admin/${props.kind === "organizer" ? "organizadores" : "convidados"}/${props.id}`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setPending(true);
    try {
      const response = await fetch(base, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.get("name"),
          email: values.get("email"),
          ...(props.kind === "guest" ? { phone: values.get("phone") } : {}),
          reason: values.get("reason"),
        }),
      });
      if (response.status === 401) { router.replace("/admin/entrar"); return; }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar.");
      toast.success("Perfil atualizado");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  async function changeAccess() {
    const reason = accessReason.trim();
    if (reason.length < 5 || reason.length > 300 || pending) return;
    const nextActive = !active;
    setPending(true);
    try {
      const response = await fetch(base, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive, reason }),
      });
      if (response.status === 401) { router.replace("/admin/entrar"); return; }
      const result = await response.json() as { message?: string; active?: boolean; notification?: "sent" | "unavailable" | "failed" };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível alterar o acesso.");
      if (typeof result.active !== "boolean") throw new Error("Não foi possível confirmar a situação da conta. Atualize a página.");
      setActive(result.active);
      setAccessOpen(false);
      setAccessReason("");
      toast.success(result.active ? "Conta reativada" : "Conta suspensa", {
        description: result.notification === "sent" ? "Aviso enviado por e-mail." : result.notification ? "O acesso foi alterado, mas o e-mail não pôde ser enviado. Confira o SMTP e o endereço verificado." : undefined,
      });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o acesso.");
    } finally { setPending(false); }
  }

  async function remove() {
    setPending(true);
    try {
      const response = await fetch(base, { method: "DELETE" });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível excluir.");
      toast.success("Conta excluída");
      router.push(`/admin/${props.kind === "organizer" ? "organizadores" : "convidados"}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir.");
      setDeleteOpen(false);
    } finally {
      setPending(false);
    }
  }

  return <>
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <Field htmlFor={`account-name-${props.id}`} label="Nome" required>
        <Input id={`account-name-${props.id}`} name="name" defaultValue={props.name} required minLength={2} maxLength={100} />
      </Field>
      <Field htmlFor={`account-email-${props.id}`} label="E-mail">
        <Input id={`account-email-${props.id}`} name="email" defaultValue={props.email} type="email" required={props.kind === "organizer"} maxLength={254} />
      </Field>
      {props.kind === "guest" && <Field htmlFor={`account-phone-${props.id}`} label="Telefone">
        <Input id={`account-phone-${props.id}`} name="phone" defaultValue={props.phone ?? ""} inputMode="tel" maxLength={20} />
      </Field>}
      <Field htmlFor={`account-reason-${props.id}`} label="Motivo da alteração" required className="sm:col-span-2">
        <Input id={`account-reason-${props.id}`} name="reason" placeholder="Registro exibido na auditoria" required minLength={5} maxLength={300} />
      </Field>
      <div className="sm:col-span-2">
        <Button disabled={pending} type="submit">Salvar alterações</Button>
      </div>
    </form>
    <section className="space-y-4 border-t border-app-line pt-5" aria-labelledby={`access-heading-${props.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 id={`access-heading-${props.id}`} className="flex items-center gap-2 font-heading text-lg font-semibold">
            {active ? <ShieldCheck className="size-5 text-emerald-600" aria-hidden="true" /> : <Ban className="size-5 text-app-danger-ink" aria-hidden="true" />} Controle de acesso
          </h3>
          <p className="mt-1 text-sm text-app-ink-muted">Suspenda o acesso sem excluir os dados da conta. A suspensão permanece até uma reativação administrativa.</p>
        </div>
        <span role="status" className={`rounded-full px-3 py-1 text-xs font-semibold ${active ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"}`}>{active ? "Ativa" : "Suspensa"}</span>
      </div>
      <Button type="button" variant={active ? "destructive" : "outline"} disabled={pending} onClick={() => { setAccessReason(""); setAccessOpen(true); }}>
        {active ? <Ban /> : <ShieldCheck />}{active ? "Suspender conta" : "Reativar conta"}
      </Button>
    </section>
    <section className="space-y-3 border-t border-app-line pt-5">
      <h3 className="font-heading text-lg font-semibold">Exclusão definitiva</h3>
      <p className="text-sm text-app-ink-muted">Excluir é diferente de suspender e não pode ser desfeito.</p>
      <Button disabled={pending} onClick={() => setDeleteOpen(true)} type="button" variant="destructive"><Trash2 />Excluir conta</Button>
    </section>
    <AlertDialog open={accessOpen} onOpenChange={open => { if (!pending) { setAccessOpen(open); if (!open) setAccessReason(""); } }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{active ? "Suspender esta conta?" : "Reativar esta conta?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {active ? "O acesso será bloqueado e as sessões serão encerradas. Os dados e o histórico serão preservados." : "O acesso será liberado. A pessoa precisará entrar novamente na conta."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field label="Motivo obrigatório" htmlFor={`access-reason-${props.id}`} required>
          <ControlTextarea id={`access-reason-${props.id}`} value={accessReason} onChange={event => setAccessReason(event.target.value)} rows={3} minLength={5} maxLength={300} disabled={pending} required placeholder="Informe o motivo para a auditoria" className="w-full rounded-app-lg border border-app-line bg-app-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-ring" />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction type="button" variant={active ? "destructive" : "default"} disabled={pending || accessReason.trim().length < 5} onClick={event => { event.preventDefault(); void changeAccess(); }}>
            {pending ? "Processando…" : active ? "Confirmar suspensão" : "Confirmar reativação"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir esta conta?</AlertDialogTitle>
          <AlertDialogDescription>
            {props.kind === "guest" ? "As sessões, respostas e pedidos vinculados ao convidado também serão removidos." : "A conta e seus vínculos de organização serão removidos. As organizações com histórico continuarão protegidas."}
            Esta ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={(event) => { event.preventDefault(); void remove(); }}>Excluir definitivamente</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
