"use client";

import { FormEvent, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Mail,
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
  emailVerified: boolean;
  emailNotificationsEnabled: boolean;
  googlePicture: string | null;
  googleLinked: boolean;
  migrationRequired?: boolean;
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
  const [email, setEmail] = useState(account.email ?? "");
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(
    account.emailNotificationsEnabled !== false,
  );
  const [emailVerified] = useState(account.emailVerified === true);
  const [verificationCode, setVerificationCode] = useState("");
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [resending, setResending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const accountResponse = await fetch("/api/guest/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone || null }),
      });
      const accountResult = (await accountResponse.json()) as {
        account?: GuestAccount;
        message?: string;
      };
      if (!accountResponse.ok || !accountResult.account) {
        throw new Error(
          accountResult.message ?? "Não foi possível salvar as alterações.",
        );
      }

      const emailResponse = await fetch("/api/guest/account/email", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(account.googleLinked ? {} : { email: email || null }),
          emailNotificationsEnabled,
        }),
      });
      const emailResult = (await emailResponse.json()) as {
        account?: GuestAccount;
        message?: string;
        verificationMessage?: string;
      };
      if (!emailResponse.ok || !emailResult.account) {
        throw new Error(
          emailResult.message ?? "Não foi possível salvar seu e-mail.",
        );
      }

      const merged: GuestAccount = {
        ...emailResult.account,
        name: accountResult.account.name,
        phone: accountResult.account.phone,
      };

      if (emailResult.verificationMessage) {
        toast.warning("Configurações salvas. Reenvie o código de verificação.", {
          description: emailResult.verificationMessage,
        });
      } else {
        toast.success("Configurações atualizadas");
      }
      onSaved(merged);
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

  async function resendVerification() {
    setResending(true);
    try {
      const response = await fetch("/api/guest/account/email", {
        method: "POST",
      });
      const result = (await response.json()) as {
        account?: GuestAccount;
        message?: string;
      };
      if (!response.ok || !result.account) {
        throw new Error(result.message ?? "Não foi possível reenviar.");
      }
      toast.success("E-mail de verificação reenviado");
    } catch (error) {
      toast.error("Não foi possível reenviar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setResending(false);
    }
  }

  async function confirmEmailCode() {
    setVerifyingCode(true);
    try {
      const response = await fetch("/api/guest/account/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: verificationCode }),
      });
      const result = (await response.json()) as {
        account?: GuestAccount;
        message?: string;
      };
      if (!response.ok || !result.account) {
        throw new Error(result.message ?? "Não foi possível confirmar.");
      }
      toast.success("E-mail verificado");
      onSaved(result.account);
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível confirmar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setVerifyingCode(false);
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

            {!account.googleLinked && (
              <label className="block space-y-2">
                <span className="text-sm font-semibold">E-mail</span>
                <span className="relative block">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    autoComplete="email"
                    className={`${inputClass} pl-10`}
                    maxLength={254}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="voce@exemplo.com"
                    type="email"
                    value={email}
                  />
                </span>
                <span className="block text-xs leading-5 text-muted-foreground">
                  Usado para enviar lembretes e confirmações dos seus eventos.
                  O endereço precisa ser verificado antes de receber mensagens.
                </span>
                {email && !emailVerified && (
                  <span className="mt-2 block space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-amber-900">
                      E-mail ainda não verificado.
                      <button
                        className="font-semibold text-amber-900 underline"
                        disabled={resending}
                        onClick={() => void resendVerification()}
                        type="button"
                      >
                        {resending ? "Enviando..." : "Reenviar código"}
                      </button>
                    </span>
                    <span className="flex gap-2">
                      <input
                        autoComplete="one-time-code"
                        className="h-10 flex-1 rounded-lg border border-amber-500/30 bg-background px-3 text-center text-sm tracking-[0.4em] outline-none focus:border-primary"
                        inputMode="numeric"
                        maxLength={6}
                        onChange={(event) =>
                          setVerificationCode(
                            event.target.value.replace(/\D/g, "").slice(0, 6),
                          )
                        }
                        placeholder="000000"
                        value={verificationCode}
                      />
                      <button
                        className="h-10 rounded-lg bg-amber-900 px-3 text-xs font-semibold text-white transition hover:bg-amber-950 disabled:opacity-60"
                        disabled={verifyingCode || verificationCode.length !== 6}
                        onClick={() => void confirmEmailCode()}
                        type="button"
                      >
                        {verifyingCode ? "..." : "Confirmar"}
                      </button>
                    </span>
                  </span>
                )}
                {email && emailVerified && (
                  <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <BadgeCheck className="size-4" />
                    E-mail verificado
                  </span>
                )}
              </label>
            )}

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 p-4">
              <input
                checked={emailNotificationsEnabled}
                className="mt-1 size-4 accent-primary"
                onChange={(event) =>
                  setEmailNotificationsEnabled(event.target.checked)
                }
                type="checkbox"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Receber notificações por e-mail
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  Você pode desativar a qualquer momento. Usamos seu e-mail
                  apenas para comunicações sobre os eventos em que você participa.
                </span>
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
