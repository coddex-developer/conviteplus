"use client";

import { FormEvent, useState } from "react";
import {
  AlertTriangle,
  Phone,
  Save,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type GuestAccount = {
  name: string;
  phone: string | null;
  email: string | null;
  googlePicture: string | null;
  googleLinked: boolean;
};

type Props = {
  account: GuestAccount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (account: GuestAccount) => void;
  onDeleted: () => void;
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

export function GuestAccountSettingsDialog({
  account,
  open,
  onOpenChange,
  onSaved,
  onDeleted,
}: Props) {
  const [name, setName] = useState(account.name);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/guest/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone || null }),
      });
      const result = (await response.json()) as {
        account?: GuestAccount;
        message?: string;
      };
      if (!response.ok || !result.account) {
        throw new Error(result.message ?? "Não foi possível salvar as alterações.");
      }

      toast.success("Configurações atualizadas");
      onSaved(result.account);
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível atualizar sua conta", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    try {
      const response = await fetch("/api/guest/account", { method: "DELETE" });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível excluir sua conta.");
      }

      toast.success("Conta excluída");
      onDeleted();
    } catch (error) {
      toast.error("Não foi possível excluir sua conta", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <>
      <Dialog
        onOpenChange={(nextOpen) => {
          if (!saving && !deleting) onOpenChange(nextOpen);
        }}
        open={open}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto p-0 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-3xl">
          <div className="border-b border-border/70 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 sm:p-7">
            <DialogHeader>
              <span className="mb-1 flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <UserRound className="size-5" />
              </span>
              <DialogTitle className="font-heading text-2xl font-semibold">
                Configurações da conta
              </DialogTitle>
              <DialogDescription className="leading-6">
                Atualize seu nome e, se desejar, informe um telefone para contato.
              </DialogDescription>
            </DialogHeader>
          </div>

          <form className="space-y-5 p-5 sm:p-7" onSubmit={saveSettings}>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">Nome completo</span>
              <span className="relative block">
                <UserRound className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  autoComplete="name"
                  className={`${inputClass} pl-10`}
                  maxLength={100}
                  minLength={2}
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </span>
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-semibold">Telefone com DDD</span>
              <span className="relative block">
                <Phone className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
                <BrazilianPhoneInput
                  autoComplete="tel"
                  className={`${inputClass} pl-10`}
                  onChange={setPhone}
                  placeholder="(11) 99999-9999"
                  value={phone}
                />
              </span>
              <span className="block text-xs leading-5 text-muted-foreground">
                Opcional. Se preferir, você pode adicionar esse número depois.
                Ao trocar um telefone já cadastrado, suas respostas e pedidos
                serão transferidos para o novo número.
              </span>
            </label>

            {account.googleLinked && account.email && (
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Conta Google vinculada
                </p>
                <p className="mt-1 break-all text-sm font-medium">
                  {account.email}
                </p>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-border/70 pt-5 sm:flex-row sm:justify-between">
              <Button
                className="sm:mr-auto"
                disabled={saving || deleting}
                onClick={() => setDeleteOpen(true)}
                type="button"
                variant="destructive"
              >
                <Trash2 />
                Excluir minha conta
              </Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  disabled={saving || deleting}
                  onClick={() => onOpenChange(false)}
                  type="button"
                  variant="outline"
                >
                  Cancelar
                </Button>
                <Button disabled={saving || deleting} type="submit">
                  <Save />
                  {saving ? "Salvando..." : "Salvar alterações"}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!deleting) setDeleteOpen(nextOpen);
        }}
        open={deleteOpen}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Excluir sua conta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é permanente. Sua conta, respostas aos eventos e
              pedidos de participação serão excluídos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              Manter minha conta
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={() => void deleteAccount()}
              variant="destructive"
            >
              {deleting ? "Excluindo..." : "Excluir conta"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
