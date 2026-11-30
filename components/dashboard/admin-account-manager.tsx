"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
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
          active: values.get("active") === "on",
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
      <Field htmlFor={`account-active-${props.id}`} label="Acesso à plataforma">
        <label className="flex h-10 items-center gap-3 rounded-app-xl border border-app-line bg-app-surface-muted px-4 text-sm">
          <input className="size-4 accent-app-brand" id={`account-active-${props.id}`} name="active" type="checkbox" defaultChecked={props.active} />
          Conta ativa
        </label>
      </Field>
      <Field htmlFor={`account-reason-${props.id}`} label="Motivo da alteração" required className="sm:col-span-2">
        <Input id={`account-reason-${props.id}`} name="reason" placeholder="Registro exibido na auditoria" required minLength={5} maxLength={300} />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
        <Button disabled={pending} type="submit">{pending ? "Salvando…" : "Salvar alterações"}</Button>
        <Button disabled={pending} onClick={() => setDeleteOpen(true)} type="button" variant="destructive"><Trash2 />Excluir conta</Button>
      </div>
    </form>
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
