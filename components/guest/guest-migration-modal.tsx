"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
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

export function GuestMigrationModal({
  open,
  onDone,
}: {
  open: boolean;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"choice" | "email" | "code">("choice");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch("/api/guest/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "login" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível enviar o código.");
      }
      setStep("code");
    } catch (error) {
      toast.error("Não foi possível enviar o código", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSending(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerifying(true);
    try {
      const response = await fetch("/api/guest/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, purpose: "login" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Código inválido.");
      }
      toast.success("Conta migrada com sucesso");
      onDone();
    } catch (error) {
      toast.error("Não foi possível concluir a migração", {
        description: error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Dialog onOpenChange={() => {}} open={open}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">
            Estamos atualizando a forma de acesso ao ConvitePlus
          </DialogTitle>
          <DialogDescription>
            Estamos melhorando a segurança e a experiência de acesso. O acesso
            por número de telefone foi descontinuado. Agora, sua conta utiliza o
            e-mail como identificação principal.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm leading-6 text-muted-foreground">
          <p>
            Para continuar utilizando a plataforma, escolha uma das opções
            abaixo. Seus eventos, convites e confirmações anteriores continuarão
            preservados.
          </p>

          {step === "choice" && (
            <div className="space-y-3 pt-2">
              <Button
                className="w-full"
                onClick={() => setStep("email")}
                size="lg"
              >
                Continuar com e-mail
              </Button>
              <form action="/api/guest/auth/google" method="get">
                <ControlInput name="mode" type="hidden" value="link" />
                <ControlInput name="next" type="hidden" value="/convidado" />
                <Button className="w-full" size="lg" type="submit" variant="outline">
                  Continuar com Google
                </Button>
              </form>
            </div>
          )}

          {step === "email" && (
            <form className="space-y-3 pt-2" onSubmit={requestCode}>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Seu e-mail</span>
                <ControlInput
                  autoComplete="email"
                  className={inputClass}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="voce@exemplo.com"
                  required
                  type="email"
                  value={email}
                />
              </label>
              <Button className="w-full" disabled={sending} size="lg" type="submit">
                {sending ? "Enviando código..." : "Enviar código de segurança"}
              </Button>
              <ControlButton
                className="w-full text-sm font-medium text-muted-foreground hover:text-primary"
                onClick={() => setStep("choice")}
                type="button"
              >
                Voltar
              </ControlButton>
            </form>
          )}

          {step === "code" && (
            <form className="space-y-3 pt-2" onSubmit={verifyCode}>
              <p>
                Enviamos um código de 6 dígitos para{" "}
                <span className="font-semibold text-foreground">{email}</span>.
              </p>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Código</span>
                <ControlInput
                  autoComplete="one-time-code"
                  className={`${inputClass} text-center text-xl tracking-[0.5em]`}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  required
                  value={code}
                />
              </label>
              <Button
                className="w-full"
                disabled={verifying || code.length !== 6}
                size="lg"
                type="submit"
              >
                {verifying ? "Verificando..." : "Confirmar e concluir"}
              </Button>
            </form>
          )}
        </div>

        <DialogFooter>
          <p className="text-xs text-muted-foreground">
            Esta etapa é necessária para proteger sua conta e preservar seus
            dados.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

