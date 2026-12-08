"use client";
import { AppSurface } from "@/components/ui/app-surfaces";
import { ControlButton } from "@/components/ui/controls";
import { Tabs } from "@base-ui/react/tabs";
import {
  Activity, CheckCircle2, CircleAlert, Copy, FlaskConical, Globe, KeyRound,
  LoaderCircle, LockKeyhole, Pencil, Radio, WalletCards, Webhook, Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { copyTextToClipboard } from "@/lib/clipboard";
import type { MercadoPagoMode } from "@/lib/mercado-pago";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

type CredentialStatus = {
  collectorId: string;
  testSeller: boolean;
  checkedAt?: string;
  firstSignedWebhookAt?: string;
};

const environments = {
  test: { name: "Teste", description: "Simule pagamentos", icon: FlaskConical },
  production: { name: "Produção", description: "Receba pagamentos reais", icon: WalletCards },
} as const;
const modes = ["test", "production"] as const;

export function MercadoPagoSettings({ activeMode, testModeEnabled, origin, settings }: {
  activeMode: MercadoPagoMode;
  testModeEnabled: boolean;
  origin: string | null;
  settings: Partial<Record<MercadoPagoMode, CredentialStatus>>;
}) {
  return (
    <div className="space-y-5">
      <ModeControl enabled={testModeEnabled} settings={settings} />
      <AppSurface as="dl" className="grid divide-y divide-app-line sm:grid-cols-[minmax(14rem,2fr)_3fr] sm:divide-x sm:divide-y-0">
        <div className="flex min-w-0 items-start gap-3 p-4 sm:p-5">
          <IconTile icon={Radio} />
          <div className="min-w-0">
            <dt className="text-xs font-medium text-app-ink-muted">Ambiente em uso no checkout</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-app-ink">{environments[activeMode].name}</span>
              <Badge tone={activeMode === "production" ? "success" : "info"}>
                {activeMode === "production" ? "Pagamentos reais" : "Simulação"}
              </Badge>
            </dd>
            <dd className="mt-1 text-xs leading-5 text-app-ink-muted">
              Controlado pelo interruptor de modo de desenvolvimento acima.
            </dd>
          </div>
        </div>
        <div className="flex min-w-0 items-start gap-3 p-4 sm:p-5">
          <IconTile icon={Globe} />
          <div className="min-w-0">
            <dt className="text-xs font-medium text-app-ink-muted">Origem pública do checkout</dt>
            <dd className="mt-1 break-all font-semibold text-app-ink">{origin ?? "Origem HTTPS pendente"}</dd>
            {!origin && (
              <dd className="mt-1 text-xs leading-5 text-app-ink-muted">
                Configure uma origem HTTPS válida em <code className="break-all">MERCADO_PAGO_CHECKOUT_ORIGIN</code> ou, na ausência dessa variável, em <code>PUBLIC_APP_URL</code>.
              </dd>
            )}
          </div>
        </div>
      </AppSurface>

      <Tabs.Root defaultValue={activeMode} className="space-y-4">
        <Tabs.List aria-label="Ambiente do Mercado Pago" className="grid grid-cols-2 gap-1 rounded-app-xl border border-app-line bg-app-surface-muted/50 p-1.5">
          {modes.map((mode) => {
            const { name, description, icon: Icon } = environments[mode];
            return (
              <Tabs.Tab
                key={mode}
                value={mode}
                className="group flex min-w-0 items-center gap-2 rounded-app-lg border border-transparent px-2.5 py-2.5 text-left text-app-ink-muted outline-none hover:text-app-ink focus-visible:ring-2 focus-visible:ring-app-ring data-active:border-app-line data-active:bg-app-surface data-active:text-app-ink data-active:shadow-app-sm sm:gap-3 sm:px-3.5"
              >
                <Icon aria-hidden="true" className="size-[18px] shrink-0 group-data-active:text-app-brand-ink" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-xs leading-4 text-app-ink-muted">{description}</span>
                </span>
              </Tabs.Tab>
            );
          })}
        </Tabs.List>

        {modes.map((mode) => (
          <Tabs.Panel key={mode} value={mode} keepMounted className="rounded-app-xl outline-none focus-visible:ring-2 focus-visible:ring-app-ring">
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <Credentials mode={mode} status={settings[mode]} />
              <WebhookSettings mode={mode} url={origin ? `${origin}/api/mercado-pago/webhook/${mode}` : null} firstSignedAt={settings[mode]?.firstSignedWebhookAt} />
            </div>
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </div>
  );
}

function ModeControl({ enabled, settings }: {
  enabled: boolean;
  settings: Partial<Record<MercadoPagoMode, CredentialStatus>>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const currentConfigured = Boolean(settings[enabled ? "test" : "production"]);

  async function toggle() {
    setPending(true);
    try {
      const response = await fetch("/api/admin/mercado-pago", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testModeEnabled: !enabled }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message ?? "Não foi possível alterar o modo.");
      toast.success(enabled ? "Modo de produção ativado" : "Modo de desenvolvimento ativado");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar o modo.");
    } finally {
      setPending(false);
    }
  }

  return <AppSurface as="section" className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between ${enabled ? "border-app-warning bg-app-warning-soft/60" : ""}`}>
    <div className="flex items-start gap-3">
      <IconTile icon={Zap} />
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-lg font-semibold">Modo de desenvolvimento</h2>
          <Badge tone={enabled ? "info" : "success"}>{enabled ? "Ativado" : "Produção ativa"}</Badge>
        </div>
        <p className="mt-1 text-sm leading-5 text-app-ink-muted">
          {enabled
            ? `O sistema usará as credenciais de teste. ${currentConfigured ? "Elas estão configuradas." : "Complete as credenciais de teste para liberar os planos."}`
            : `O modo de teste está desligado. O sistema usará as credenciais de produção. ${currentConfigured ? "Elas estão configuradas." : "Sem credenciais de produção, os planos permanecerão desabilitados."}`}
        </p>
      </div>
    </div>
    <ControlButton
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label="Ativar modo de desenvolvimento"
      disabled={pending}
      onClick={() => void toggle()}
      className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-50 ${enabled ? "bg-app-warning" : "bg-app-ink/20"}`}
    >
      <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${enabled ? "left-7" : "left-1"}`} />
    </ControlButton>
  </AppSurface>;
}

function IconTile({ icon: Icon }: { icon: typeof KeyRound }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink">
      <Icon aria-hidden="true" className="size-[18px]" />
    </span>
  );
}

function SettingsHeading({ title, description, icon, children }: {
  title: string;
  description: string;
  icon: typeof KeyRound;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-app-line px-4 py-4 sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <IconTile icon={icon} />
        <div className="min-w-0">
          <h2 className="font-heading text-lg leading-tight font-semibold text-app-ink">{title}</h2>
          <p className="mt-1 text-sm leading-5 text-app-ink-muted">{description}</p>
        </div>
      </div>
      {children}
    </header>
  );
}

function Credentials({ mode, status }: { mode: MercadoPagoMode; status?: CredentialStatus }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [request, setRequest] = useState<"PUT" | "POST" | null>(null);
  const [refreshing, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const busy = request !== null || refreshing;
  const hintId = `${mode}-credentials-hint`;

  async function submit(method: "PUT" | "POST", values: { accessToken?: string; webhookSecret?: string } = {}) {
    setRequest(method);
    setMessage(null);

    const fallback = method === "PUT" ? "Não foi possível salvar as credenciais." : "Não foi possível testar o Access Token.";
    try {
      const response = await fetch("/api/admin/mercado-pago", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, ...values }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage({ error: true, text: typeof result?.message === "string" ? result.message : fallback });
        return false;
      }

      if (method === "PUT") setEditing(false);
      setMessage({
        error: false,
        text: method === "PUT"
          ? "Credenciais salvas e Access Token validado."
          : "Access Token validado pelo Mercado Pago.",
      });
      startTransition(() => router.refresh());
      return true;
    } catch {
      setMessage({ error: true, text: fallback });
      return false;
    } finally {
      setRequest(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const accessToken = String(fields.get("accessToken") ?? "").trim();
    const webhookSecret = String(fields.get("webhookSecret") ?? "").trim();
    if (!accessToken && !webhookSecret) {
      setMessage({ error: true, text: "Preencha a credencial que deseja alterar." });
      return;
    }

    const saved = await submit("PUT", {
      accessToken: accessToken || undefined,
      webhookSecret: webhookSecret || undefined,
    });
    if (saved) form.reset();
  }

  return (
    <AppSurface as="section" className="min-w-0" aria-busy={busy}>
      <SettingsHeading title="Credenciais" description="Acesso da aplicação à API do Mercado Pago." icon={KeyRound}>
        <Badge tone={status ? "success" : "warning"} size="lg" className="self-center">
          {status ? <LockKeyhole aria-hidden="true" className="size-3.5" /> : <CircleAlert aria-hidden="true" className="size-3.5" />}
          {status ? "Salvas" : "Pendente"}
        </Badge>
      </SettingsHeading>

      <div className="space-y-4 p-4 sm:p-5">
        {status && (
          <dl className="grid gap-x-5 gap-y-3 rounded-app-lg border border-app-line bg-app-surface-muted/40 px-4 py-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-app-ink-muted">ID da conta vendedora</dt>
              <dd className="mt-1 break-all font-mono text-sm font-semibold text-app-ink">{status.collectorId}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-app-ink-muted">Última validação do token</dt>
              <dd className="mt-1 text-sm font-semibold text-app-ink">
                {status.checkedAt
                  ? <time dateTime={status.checkedAt}>{formatDateTimeInTimeZone(status.checkedAt)}</time>
                  : "Sem registro"}
              </dd>
            </div>
          </dl>
        )}

        {mode === "test" && !status?.testSeller && (
          <p className="text-sm leading-5 text-app-ink-muted">
            Para testar assinaturas, use o Access Token da seção Produção de uma aplicação criada na conta vendedora de teste.
          </p>
        )}

        {message && !editing && (
          <p
            role={message.error ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-app-md px-3 py-2.5 text-sm leading-5 ${message.error ? "bg-app-danger-soft text-app-danger-ink" : "bg-app-success-soft text-app-success-ink"}`}
          >
            {message.error
              ? <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              : <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
            {message.text}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap gap-2 border-t border-app-line p-4 sm:px-5">
        {status && <Button type="button" size="lg" disabled={busy} onClick={() => void submit("POST")}>
          {request === "POST" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Activity aria-hidden="true" />}
          {request === "POST" ? "Testando token…" : "Testar Access Token"}
        </Button>}
        <Button type="button" variant={status ? "outline" : "default"} size="lg" disabled={busy} onClick={() => { setEditing(true); setMessage(null); }}>
          <Pencil aria-hidden="true" />{status ? "Editar credenciais" : "Configurar credenciais"}
        </Button>
      </footer>
      <Dialog open={editing} onOpenChange={next => { if (!busy) { setEditing(next); if (!next) setMessage(null); } }}>
        <DialogContent showCloseButton={!busy}>
          <DialogHeader><DialogTitle>{status ? "Editar credenciais" : "Configurar credenciais"}</DialogTitle><DialogDescription>Ambiente: {environments[mode].name}. Os dados serão validados antes de salvar.</DialogDescription></DialogHeader>
          <form id={`${mode}-credentials`} onSubmit={save} className="space-y-4">
            <p id={hintId} className="text-sm leading-5 text-app-ink-muted">
              {status
                ? "Preencha apenas o que deseja substituir. Os campos em branco mantêm os valores salvos."
                : "Copie o Access Token e a assinatura secreta da mesma aplicação no Mercado Pago."}
            </p>
            <Field htmlFor={`${mode}-token`} label="Access Token" required={!status}>
              <Input
                id={`${mode}-token`}
                name="accessToken"
                type="password"
                minLength={16}
                maxLength={500}
                required={!status}
                disabled={busy}
                autoComplete="new-password"
                spellCheck={false}
                aria-describedby={hintId}
                placeholder={status ? "Cole um novo Access Token" : "Cole o Access Token da aplicação"}
              />
            </Field>
            <Field htmlFor={`${mode}-webhook`} label="Assinatura secreta do webhook" required={!status}>
              <Input
                id={`${mode}-webhook`}
                name="webhookSecret"
                type="password"
                minLength={16}
                maxLength={500}
                required={!status}
                disabled={busy}
                autoComplete="new-password"
                spellCheck={false}
                aria-describedby={hintId}
                placeholder={status ? "Cole uma nova assinatura secreta" : "Cole a assinatura da configuração de Webhooks"}
              />
            </Field>
            {message?.error && <p role="alert" className="rounded-app-md bg-app-danger-soft p-3 text-sm text-app-danger-ink">{message.text}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-app-line pt-4">
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditing(false); setMessage(null); }}>Cancelar</Button>
              <Button type="submit" disabled={busy}>{request === "PUT" ? "Validando token…" : "Validar e salvar"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppSurface>
  );
}

function WebhookSettings({ mode, url, firstSignedAt }: {
  mode: MercadoPagoMode;
  url: string | null;
  firstSignedAt?: string;
}) {
  return (
    <AppSurface as="section" className="min-w-0">
      <SettingsHeading title="Webhook" description="Recebimento de notificações do Mercado Pago." icon={Webhook} />

      <div className="space-y-4 p-4 sm:p-5">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-app-ink">URL de {mode === "test" ? "teste" : "produção"}</p>
          {url ? (
            <>
              <code className="block rounded-app-md border border-app-line bg-app-surface-muted/50 px-3 py-2.5 text-xs leading-5 break-all text-app-ink">
                {url}
              </code>
              <Button type="button" variant="outline" onClick={async () => {
                const copied = await copyTextToClipboard(url);
                if (copied) toast.success("URL do webhook copiada.");
                else toast.error("Selecione o endereço acima para copiá-lo.");
              }}>
                <Copy aria-hidden="true" />
                Copiar URL
              </Button>
            </>
          ) : (
            <p className="rounded-app-md border border-dashed border-app-line-strong px-3 py-2.5 text-sm text-app-ink-muted">
              Disponível após definir a origem pública do checkout.
            </p>
          )}
        </div>

        <div className="space-y-2 border-t border-app-line pt-4">
          <p className="text-sm font-semibold text-app-ink">Configuração no Mercado Pago</p>
          <p className="text-sm leading-5 text-app-ink-muted">
            Abra Webhooks na aplicação, cadastre a URL deste ambiente e selecione <strong>Pagamentos</strong> e <strong>Planos e assinaturas</strong>. Depois, salve a assinatura secreta em Credenciais.
          </p>
        </div>
      </div>

      <footer className="flex items-start gap-2.5 border-t border-app-line p-4 sm:px-5">
        {firstSignedAt
          ? <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-app-success-ink" />
          : <Radio aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-app-ink-muted" />}
        <div className="space-y-1">
          <p className="text-sm font-semibold text-app-ink">
            {firstSignedAt ? "Primeira notificação assinada recebida" : "Aguardando notificação assinada"}
          </p>
          <p className="text-xs leading-5 text-app-ink-muted">
            {firstSignedAt
              ? <time dateTime={firstSignedAt}>{formatDateTimeInTimeZone(firstSignedAt)}</time>
              : "Após configurar o webhook, envie uma notificação pelo Mercado Pago e recarregue a página."}
          </p>
        </div>
      </footer>
    </AppSurface>
  );
}
