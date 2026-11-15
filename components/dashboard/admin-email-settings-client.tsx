"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, MailWarning, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type EmailSettingsData = {
  email: {
    fromEmail: string;
    fromName: string;
    host: string;
    port: number;
    encryption: "ssl" | "starttls";
    username: string;
    hasPassword: boolean;
    testedAt: string | null;
    enabled: boolean;
    confirmedReminderDays: number;
    maybeReminderDays: number;
    maybeFinalReminderDays: number;
  };
  templates: Record<string, { subject: string; body: string }>;
  variables: { name: string; description: string }[];
};

type ApiResponse = {
  message?: string;
  settings?: EmailSettingsData;
};

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

export function AdminEmailSettingsClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [fromEmail, setFromEmail] = useState("coddexdeveloper@conviteplus.online");
  const [fromName, setFromName] = useState("ConvitePlus");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("465");
  const [encryption, setEncryption] = useState<"ssl" | "starttls">("ssl");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [testedAt, setTestedAt] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [confirmedReminderDays, setConfirmedReminderDays] = useState("1");
  const [maybeReminderDays, setMaybeReminderDays] = useState("3");
  const [maybeFinalReminderDays, setMaybeFinalReminderDays] = useState("1");
  const [testEmail, setTestEmail] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch("/api/dashboard/email-settings", { cache: "no-store" })
        .then(async (response) => {
          const data = (await response.json()) as
            | EmailSettingsData
            | { message?: string };
          if (response.status === 401) {
            router.replace("/login");
            return null;
          }
          if (!response.ok || !("email" in data)) {
            throw new Error(
              !("email" in data) && data.message
                ? data.message
                : "Não foi possível carregar as configurações.",
            );
          }
          return data;
        })
        .then((data) => {
          if (!data) return;
          setFromEmail(data.email.fromEmail);
          setFromName(data.email.fromName);
          setHost(data.email.host);
          setPort(String(data.email.port));
          setEncryption(data.email.encryption);
          setUsername(data.email.username);
          setHasPassword(data.email.hasPassword);
          setTestedAt(data.email.testedAt);
          setEnabled(data.email.enabled);
          setConfirmedReminderDays(String(data.email.confirmedReminderDays));
          setMaybeReminderDays(String(data.email.maybeReminderDays));
          setMaybeFinalReminderDays(String(data.email.maybeFinalReminderDays));
        })
        .catch((error: unknown) => {
          toast.error("Erro ao carregar configurações de e-mail", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  function smtpPayload() {
    return {
      fromEmail,
      fromName,
      host,
      port: Number(port),
      encryption,
      username,
      password,
      testEmail,
    };
  }

  async function sendTest() {
    if (!testEmail.trim()) {
      toast.error("Informe um e-mail para receber o teste");
      return;
    }
    setTesting(true);
    try {
      const response = await fetch("/api/dashboard/email-settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(smtpPayload()),
      });
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível enviar o teste.");
      }
      toast.success("E-mail de teste enviado", {
        description: "O servidor SMTP aceitou o envio.",
      });
    } catch (error) {
      toast.error("Falha no teste de e-mail", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setTesting(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/email-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          smtpFromEmail: fromEmail,
          smtpFromName: fromName,
          smtpHost: host,
          smtpPort: Number(port),
          smtpEncryption: encryption,
          smtpUsername: username,
          ...(password ? { smtpPassword: password } : {}),
          emailNotificationsEnabled: enabled,
          emailConfirmedReminderDays: Number(confirmedReminderDays),
          emailMaybeReminderDays: Number(maybeReminderDays),
          emailMaybeFinalReminderDays: Number(maybeFinalReminderDays),
        }),
      });
      const data = (await response.json()) as ApiResponse;
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        if (data.settings) {
          setEnabled(data.settings.email.enabled);
          setHasPassword(data.settings.email.hasPassword);
          setTestedAt(data.settings.email.testedAt);
        }
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      if (data.settings) {
        setEnabled(data.settings.email.enabled);
        setHasPassword(data.settings.email.hasPassword);
        setTestedAt(data.settings.email.testedAt);
      }
      setPassword("");
      toast.success("Configurações de e-mail salvas", {
        description:
          enabled && data.settings?.email.enabled
            ? "Os envios automáticos estão ativos."
            : "Configurações salvas com segurança.",
      });
    } catch (error) {
      toast.error("Não foi possível salvar", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <h2 className="font-heading text-xl font-semibold">
          E-mail e notificações
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Configure o servidor SMTP usado para enviar as comunicações automáticas
          aos convidados. A senha é criptografada no servidor e nunca é exibida
          novamente.
        </p>
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground" role="status">
          Carregando configurações...
        </p>
      ) : (
        <form className="space-y-6" onSubmit={save}>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 p-4 sm:p-5">
            <div>
              <h3 className="font-semibold">Envio automático</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Ative apenas depois de testar a conexão com sucesso.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                checked={enabled}
                className="size-4 accent-primary"
                onChange={(event) => setEnabled(event.target.checked)}
                type="checkbox"
              />
              <span className="text-sm font-semibold">
                {enabled ? "Ativo" : "Desativado"}
              </span>
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-semibold">E-mail remetente</span>
              <input
                autoComplete="email"
                className={inputClass}
                onChange={(event) => setFromEmail(event.target.value)}
                required
                type="email"
                value={fromEmail}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">Nome do remetente</span>
              <input
                className={inputClass}
                onChange={(event) => setFromName(event.target.value)}
                placeholder="ConvitePlus"
                value={fromName}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">Servidor SMTP</span>
              <input
                autoComplete="off"
                className={inputClass}
                onChange={(event) => setHost(event.target.value)}
                placeholder="smtp.hostinger.com"
                required
                value={host}
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Porta</span>
                <input
                  className={inputClass}
                  max={65535}
                  min={1}
                  onChange={(event) => setPort(event.target.value)}
                  required
                  type="number"
                  value={port}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">Criptografia</span>
                <select
                  className={inputClass}
                  onChange={(event) =>
                    setEncryption(event.target.value as "ssl" | "starttls")
                  }
                  value={encryption}
                >
                  <option value="ssl">SSL/TLS</option>
                  <option value="starttls">STARTTLS</option>
                </select>
              </label>
            </div>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">Usuário SMTP</span>
              <input
                autoComplete="off"
                className={inputClass}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="endereço completo da conta"
                value={username}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold">Senha SMTP</span>
              <input
                autoComplete="new-password"
                className={inputClass}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={
                  hasPassword
                    ? "Já configurada — informe apenas para substituir"
                    : "Senha da caixa de e-mail"
                }
                required={!hasPassword}
                type="password"
                value={password}
              />
            </label>
          </div>

          <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Send className="size-4 text-primary" />
              <h3 className="font-semibold">Teste de conexão</h3>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Envia um e-mail real usando os dados preenchidos acima, sem salvar
              as configurações.
            </p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1 space-y-2">
                <span className="text-sm font-semibold">
                  E-mail para receber o teste
                </span>
                <input
                  className={inputClass}
                  onChange={(event) => setTestEmail(event.target.value)}
                  placeholder="voce@exemplo.com"
                  type="email"
                  value={testEmail}
                />
              </label>
              <Button
                disabled={testing}
                onClick={() => void sendTest()}
                size="lg"
                type="button"
                variant="outline"
              >
                {testing ? "Enviando teste..." : "Enviar e-mail de teste"}
              </Button>
            </div>
            {testedAt ? (
              <div className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
                <CheckCircle2 className="size-4" />
                Conexão testada com sucesso em{" "}
                {new Date(testedAt).toLocaleString("pt-BR")}.
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2 text-sm text-amber-700">
                <MailWarning className="size-4" />
                Nenhum teste bem-sucedido registrado ainda.
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border/70 bg-muted/20 p-4 sm:p-5">
            <h3 className="font-semibold">Intervalos de envio</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Defina com quantos dias de antecedência as mensagens automáticas
              são disparadas.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block space-y-2">
                <span className="text-sm font-semibold">
                  Confirmados — dias antes do evento
                </span>
                <input
                  className={inputClass}
                  max={365}
                  min={0}
                  onChange={(event) => setConfirmedReminderDays(event.target.value)}
                  type="number"
                  value={confirmedReminderDays}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">
                  Talvez — dias antes do prazo
                </span>
                <input
                  className={inputClass}
                  max={365}
                  min={0}
                  onChange={(event) => setMaybeReminderDays(event.target.value)}
                  type="number"
                  value={maybeReminderDays}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-semibold">
                  Talvez — lembrete final (dias)
                </span>
                <input
                  className={inputClass}
                  max={365}
                  min={0}
                  onChange={(event) =>
                    setMaybeFinalReminderDays(event.target.value)
                  }
                  type="number"
                  value={maybeFinalReminderDays}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end border-t border-border/70 pt-5">
            <Button disabled={saving} size="lg" type="submit">
              {saving ? "Salvando..." : "Salvar configurações"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}



