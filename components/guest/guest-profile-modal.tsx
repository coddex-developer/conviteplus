"use client";

import { ControlInput } from "@/components/ui/controls";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

type Account = {
  name: string;
  phone: string | null;
};

export function GuestProfileModal({
  open,
  account,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  account: Account;
  onOpenChange: (open: boolean) => void;
  onSaved: (account: Account) => void;
}) {
  const [name, setName] = useState(account.name);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/guest/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phone || null }),
      });
      const result = (await response.json()) as {
        account?: Account;
        message?: string;
      };
      if (!response.ok || !result.account) {
        throw new Error(result.message ?? "Não foi possível salvar.");
      }
      toast.success("Perfil atualizado");
      onSaved(result.account);
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível salvar", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">
            Complete seu perfil
          </DialogTitle>
          <DialogDescription>
            Adicione um telefone de contato para que os organizadores possam
            falar com você diretamente pelo WhatsApp, quando necessário.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={save}>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">Nome</span>
            <ControlInput
              className={inputClass}
              onChange={(event) => setName(event.target.value)}
              placeholder="Seu nome"
              required
              value={name}
            />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold">Telefone com DDD</span>
            <BrazilianPhoneInput
              autoComplete="tel"
              className={inputClass}
              onChange={setPhone}
              placeholder="(11) 99999-9999"
              value={phone}
            />
            <span className="block text-xs leading-5 text-muted-foreground">
              Usado apenas como contato — não enviamos SMS nem usamos o número
              como forma de acesso.
            </span>
          </label>

          <DialogFooter className="pt-2">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Agora não
            </Button>
            <Button disabled={saving} type="submit">
              {saving ? "Salvando..." : "Salvar perfil"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
