"use client";
import { ControlInput, ControlTextarea } from "@/components/ui/controls";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Eye,
  Info,
  Link2,
  MailWarning,
  RotateCcw,
  Search,
  Send,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyableVariables } from "@/components/ui/copyable-variables";
import { PageSpinner } from "@/components/ui/page-spinner";
import { StepIndicator } from "@/components/ui/step-indicator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_EMAIL_BUTTON_LABEL,
  DEFAULT_EMAIL_BUTTON_URL,
  EMAIL_VARIABLES,
  buildEmailHtml,
  emailBodyToHtml,
  isValidEmailButtonUrl,
} from "@/lib/email-notifications";
import type {
  BroadcastOverview,
  BroadcastRecipient,
  BroadcastResult,
  GuestStatus,
} from "@/lib/event-management-types";

type Props = { eventId: string; organizer?: boolean };

type StepId = 1 | 2;

const STEPS: { id: StepId; title: string; description: string }[] = [
  {
    id: 1,
    title: "Destinatários",
    description: "Escolha quem vai receber o aviso",
  },
  {
    id: 2,
    title: "Mensagem",
    description: "Escreva, revise e envie o e-mail",
  },
];

const STATUS_LABELS: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vai",
};

const STATUS_STYLES: Record<GuestStatus, string> = {
  pending: "bg-app-warning/10 text-app-warning-ink",
  confirmed: "bg-app-success/10 text-app-success-ink",
  maybe: "bg-app-brand/10 text-app-brand-ink",
  declined: "bg-muted text-muted-foreground",
};

const inputClass =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

const textareaClass =
  "min-h-44 w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

const VARIABLE_PATTERN = /\{\{\s*([a-z_]+)\s*\}\}/g;

function fillVariables(template: string, variables: Record<string, string>) {
  return template.replace(VARIABLE_PATTERN, (match, name: string) =>
    name in variables ? variables[name] : match,
  );
}

function describeExcluded(excluded: BroadcastOverview["excluded"]) {
  const parts: string[] = [];
  if (excluded.withoutEmail > 0) {
    parts.push(`${excluded.withoutEmail} sem e-mail cadastrado`);
  }
  if (excluded.unverified > 0) {
    parts.push(`${excluded.unverified} com e-mail não verificado`);
  }
  if (excluded.optedOut > 0) {
    parts.push(`${excluded.optedOut} que desativaram as notificações`);
  }
  return parts.join(" · ");
}

export function EventBroadcastClient({ eventId, organizer = false }: Props) {
  const router = useRouter();
  const endpoint = organizer
    ? `/api/organizador/eventos/${eventId}/aviso`
    : `/api/dashboard/events/${eventId}/broadcast`;
  const loginPath = organizer ? "/entrar" : "/admin/entrar";
  const backPath = organizer ? `/organizador/eventos/${eventId}` : `/admin/eventos/${eventId}`;
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<BroadcastOverview | null>(null);
  const [step, setStep] = useState<StepId>(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [buttonEnabled, setButtonEnabled] = useState(true);
  const [buttonLabel, setButtonLabel] = useState(DEFAULT_EMAIL_BUTTON_LABEL);
  const [buttonUrl, setButtonUrl] = useState(DEFAULT_EMAIL_BUTTON_URL);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSubject, setPreviewSubject] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [result, setResult] = useState<BroadcastResult | null>(null);

  useEffect(() => {
    let active = true;
    fetch(endpoint, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as
          | BroadcastOverview
          | { message?: string };
        if (response.status === 401) {
          router.replace(loginPath);
          return null;
        }
        if (!response.ok || !("recipients" in data)) {
          throw new Error(
            !("recipients" in data) && data.message
              ? data.message
              : "Não foi possível carregar os convidados.",
          );
        }
        return data;
      })
      .then((data) => {
        if (data && active) setOverview(data);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error("Erro ao carregar os convidados", {
          description:
            error instanceof Error ? error.message : "Tente novamente.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint, loginPath, router]);

  const recipients = useMemo(() => overview?.recipients ?? [], [overview]);
  const filteredRecipients = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return recipients;
    return recipients.filter(
      (recipient) =>
        recipient.name.toLowerCase().includes(term) ||
        recipient.email.toLowerCase().includes(term),
    );
  }, [query, recipients]);

  const selectedRecipients = useMemo(
    () => recipients.filter((recipient) => selected.has(recipient.id)),
    [recipients, selected],
  );
  const maxRecipients = overview?.maxRecipients ?? recipients.length;
  const allSelected =
    recipients.length > 0 &&
    selectedRecipients.length >= Math.min(recipients.length, maxRecipients);

  const previewVariables = useMemo<Record<string, string>>(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    const base: Record<string, string> = overview?.preview?.variables ?? {
      nome_convidado: "Convidado",
      nome_evento: overview?.eventName ?? "Seu evento",
      data_evento: "Data do evento",
      horario_evento: "Horário do evento",
      local_evento: "Local do evento",
      prazo_confirmacao: "Prazo de confirmação",
      link_convite: origin ? `${origin}/convite/${eventId}` : "Link do convite",
      link_dashboard: origin
        ? `${origin}/convidado`
        : "Área do convidado",
      nome_organizador: "Organizador",
      contato_organizador: "Contato do organizador",
    };
    const guest = selectedRecipients[0];
    if (!guest?.name) return base;
    return { ...base, nome_convidado: guest.name };
  }, [eventId, overview, selectedRecipients]);

  const emailsReady = Boolean(
    overview?.smtp.configured && overview?.smtp.enabled,
  );
  const buttonLink = buttonEnabled
    ? fillVariables(buttonUrl, previewVariables).trim()
    : "";
  const buttonLinkValid = !buttonEnabled || isValidEmailButtonUrl(buttonLink);
  const canContinue = selectedRecipients.length > 0;
  const canSend =
    emailsReady &&
    canContinue &&
    subject.trim().length >= 3 &&
    message.trim().length >= 10 &&
    buttonLinkValid &&
    !sending;
  const excludedDescription = overview
    ? describeExcluded(overview.excluded)
    : "";
  const previewGuestEmail = overview?.preview?.guestEmail ?? null;

  const sendChecks: {
    id: string;
    done: boolean;
    label: string;
    href?: string;
    hrefLabel?: string;
  }[] = [
    {
      id: "smtp",
      done: emailsReady,
      label: overview?.smtp.configured
        ? "Ativar o envio de e-mails nas configurações gerais"
        : "Configurar o servidor SMTP",
      href: organizer ? undefined : "/admin/configuracoes?tab=email",
      hrefLabel: organizer ? undefined : "Abrir configurações",
    },
    {
      id: "recipients",
      done: canContinue,
      label: "Selecionar pelo menos um convidado",
    },
    {
      id: "subject",
      done: subject.trim().length >= 3,
      label: "Escrever um assunto com pelo menos 3 caracteres",
    },
    {
      id: "message",
      done: message.trim().length >= 10,
      label: "Escrever uma mensagem com pelo menos 10 caracteres",
    },
    {
      id: "button",
      done: buttonLinkValid,
      label: "Corrigir a URL do botão (http, https ou {{link_convite}})",
    },
  ];
  const pendingChecks = sendChecks.filter((check) => !check.done);

  function toggleRecipient(recipient: BroadcastRecipient) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(recipient.id)) {
        next.delete(recipient.id);
        return next;
      }
      if (next.size >= maxRecipients) {
        toast.error("Limite de destinatários atingido", {
          description: `Cada envio aceita até ${maxRecipients} convidados.`,
        });
        return current;
      }
      next.add(recipient.id);
      return next;
    });
  }

  function selectAll() {
    const limit = Math.min(recipients.length, maxRecipients);
    const allowed = recipients.slice(0, limit);
    setSelected(new Set(allowed.map((recipient) => recipient.id)));
    if (recipients.length > limit) {
      toast.info(`Selecionamos os primeiros ${limit} convidados`, {
        description: `O limite por envio é de ${limit} destinatários.`,
      });
    }
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function resetButton() {
    setButtonEnabled(true);
    setButtonLabel(DEFAULT_EMAIL_BUTTON_LABEL);
    setButtonUrl(DEFAULT_EMAIL_BUTTON_URL);
  }

  function openPreview() {
    const variables = previewVariables;
    const link = buttonEnabled
      ? fillVariables(buttonUrl, variables).trim()
      : "";
    setPreviewSubject(
      fillVariables(subject.trim(), variables) || "(sem assunto)",
    );
    setPreviewHtml(
      buildEmailHtml(
        emailBodyToHtml(fillVariables(message.trim(), variables)),
        link,
        { buttonLabel: fillVariables(buttonLabel, variables), logoOrigin: window.location.origin },
      ),
    );
    setPreviewOpen(true);
  }

  async function sendBroadcast() {
    if (selectedRecipients.length === 0) {
      toast.error("Selecione ao menos um convidado");
      return;
    }
    setSending(true);
    try {
      const response = await fetch(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: subject.trim(),
            message: message.trim(),
            recipientIds: selectedRecipients.map((recipient) => recipient.id),
            button: {
              enabled: buttonEnabled,
              label: buttonEnabled ? buttonLabel.trim() : "",
              url: buttonEnabled ? buttonUrl.trim() : "",
            },
          }),
        },
      );
      const data = (await response.json()) as
        | BroadcastResult
        | { message?: string };
      if (response.status === 401) {
        router.replace(loginPath);
        return;
      }
      if (!response.ok || !("sent" in data)) {
        throw new Error(
          "message" in data && data.message
            ? data.message
            : "Não foi possível enviar o aviso.",
        );
      }
      setConfirmOpen(false);
      setResult(data);
      setStep(2);
      toast.success("Aviso enviado", {
        description: `${data.sent} e-mail(s) enviado(s)${
          data.failed > 0 ? ` · ${data.failed} com falha` : ""
        }.`,
      });
    } catch (error) {
      toast.error("Não foi possível enviar o aviso", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSending(false);
    }
  }

  return (

    <main className="min-h-[calc(100vh-72px)] bg-app-canvas">
      <div className="mx-auto w-full max-w-5xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12">
        <Link
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
          href={backPath}
        >
          <ArrowLeft className="size-4" />
          Voltar para o evento
        </Link>

        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Notificações por e-mail
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Enviar aviso em massa
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {overview?.eventName
              ? `Um único aviso personalizado para os convidados de “${overview.eventName}”.`
              : "Um único aviso personalizado para os convidados deste evento."}
          </p>
        </div>

        {overview && !emailsReady && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-app-warning/30 bg-app-warning/10 p-4 text-sm text-app-warning-ink">
            <MailWarning aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Envio de e-mails indisponível</p>
              <p className="mt-1 leading-6">
                {overview.smtp.configured
                  ? "Os envios estão desativados nas configurações gerais."
                  : "O servidor SMTP ainda não foi configurado."}{" "}
                {organizer ? "Fale com o suporte para habilitar." : <Link
                  className="font-semibold underline"
                  href="/admin/configuracoes?tab=email"
                >
                  Abrir configurações de e-mail
                </Link>}
              </p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="mt-8 rounded-3xl border border-border/70 bg-card"><PageSpinner mode="section" label="Carregando convidados" /></div>
        ) : recipients.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <Users
              aria-hidden="true"
              className="mx-auto size-8 text-primary/70"
            />
            <h2 className="mt-3 font-heading text-lg font-semibold">
              Nenhum convidado com e-mail disponível
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Só é possível enviar avisos para convidados com conta e e-mail
              verificado.{" "}
              {excludedDescription
                ? `Fora da lista: ${excludedDescription}.`
                : ""}
            </p>
          </div>
        ) : (
          <>
            <StepIndicator
              ariaLabel="Etapas do envio de aviso"
              className="mt-8"
              current={step}
              isStepDisabled={(id) => id === 2 && !canContinue}
              onStepSelect={setStep}
              steps={STEPS}
            />

            {result && (

              <section className="mt-4 rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-app-success/10 text-app-success-ink">
                    <CircleCheck aria-hidden="true" className="size-[18px]" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">
                      Último envio concluído
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {result.sent} enviado(s)
                      {result.failed > 0 ? ` · ${result.failed} com falha` : ""}
                    </p>
                  </div>
                </div>
                {result.failed > 0 && (
                  <ul className="mt-3 space-y-1 rounded-2xl bg-destructive/5 p-3 text-xs text-destructive">
                    {result.failures.slice(0, 10).map((failure) => (
                      <li key={failure.email}>
                        <span className="font-semibold">{failure.email}</span> —{" "}
                        {failure.message}
                      </li>
                    ))}
                    {result.failures.length > 10 && (
                      <li>e mais {result.failures.length - 10}...</li>
                    )}
                  </ul>
                )}
              </section>
            )}

            <section className="mt-4 rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-6">
              {step === 1 ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-lg font-semibold">
                        Quem vai receber
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {recipients.length} convidado(s) com e-mail verificado
                      </p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      {selectedRecipients.length} de {recipients.length}
                    </span>
                  </div>

                  <label className="relative block">
                    <span className="sr-only">Buscar convidado</span>
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <ControlInput
                      className={`${inputClass} pl-10`}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Buscar por nome ou e-mail"
                      type="search"
                      value={query}
                    />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      disabled={allSelected}
                      onClick={selectAll}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Selecionar todos
                    </Button>
                    <Button
                      disabled={selectedRecipients.length === 0}
                      onClick={clearSelection}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Limpar seleção
                    </Button>
                  </div>

                  <div className="max-h-80 overflow-y-auto rounded-2xl border border-border/70">
                    {filteredRecipients.length === 0 ? (
                      <p className="p-6 text-center text-sm text-muted-foreground">
                        Nenhum convidado encontrado para a busca.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/60">
                        {filteredRecipients.map((recipient) => (
                          <li key={recipient.id}>
                            <label className="flex cursor-pointer items-start gap-3 px-3.5 py-3 transition hover:bg-muted/50">
                              <ControlInput
                                checked={selected.has(recipient.id)}
                                className="mt-1 size-4 shrink-0 accent-primary"
                                onChange={() => toggleRecipient(recipient)}
                                type="checkbox"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-semibold">
                                    {recipient.name || "Convidado"}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[recipient.status]}`}
                                  >
                                    {STATUS_LABELS[recipient.status]}
                                  </span>
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                  {recipient.email}
                                </span>
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <p className="text-xs leading-5 text-muted-foreground">
                    Só aparecem convidados com e-mail verificado e que mantêm as
                    notificações ativas.
                    {excludedDescription
                      ? ` Fora da lista: ${excludedDescription}.`
                      : ""}
                  </p>

                  <div className="flex flex-col-reverse gap-2 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground">
                      {canContinue
                        ? `${selectedRecipients.length} convidado(s) selecionado(s)`
                        : "Selecione ao menos um convidado para continuar."}
                    </p>
                    <Button
                      disabled={!canContinue}
                      onClick={() => setStep(2)}
                      type="button"
                    >
                      Continuar
                      <ArrowRight />
                    </Button>
                  </div>
                </div>
              ) : (

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-lg font-semibold">
                        Mensagem do aviso
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        O aviso é enviado individualmente para{" "}
                        {selectedRecipients.length} convidado(s).
                      </p>
                    </div>
                    <Button
                      onClick={() => setStep(1)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <ArrowLeft />
                      Trocar destinatários
                    </Button>
                  </div>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold">Assunto</span>
                    <ControlInput
                      className={inputClass}
                      maxLength={200}
                      onChange={(event) => setSubject(event.target.value)}
                      placeholder="Ex.: Alteração no local do evento"
                      value={subject}
                    />
                  </label>

                  <label className="block space-y-2">
                    <span className="text-sm font-semibold">Mensagem</span>
                    <ControlTextarea
                      className={textareaClass}
                      maxLength={8000}
                      onChange={(event) => setMessage(event.target.value)}
                      placeholder={
                        "Olá, {{nome_convidado}}!\n\nTemos um aviso sobre {{nome_evento}}..."
                      }
                      value={message}
                    />
                  </label>

                  <CopyableVariables
                    description="Aceita a mesma formatação dos modelos: **negrito** e [texto](https://link)."
                    toastId="copy-broadcast-variable"
                    variables={EMAIL_VARIABLES}
                  />

                  <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                      <ControlInput
                        checked={buttonEnabled}
                        className="mt-1 size-4 accent-primary"
                        onChange={(event) =>
                          setButtonEnabled(event.target.checked)
                        }
                        type="checkbox"
                      />
                      <span>
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <Link2
                            aria-hidden="true"
                            className="size-4 text-primary"
                          />
                          Botão com link de convite
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                          Opcional. Por padrão o botão “Acessar meu convite”
                          leva cada convidado ao próprio convite.
                        </span>
                      </span>
                    </label>


                    {buttonEnabled && (
                      <div className="mt-4 space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold">
                              Texto do botão
                            </span>
                            <ControlInput
                              className={inputClass}
                              maxLength={60}
                              onChange={(event) =>
                                setButtonLabel(event.target.value)
                              }
                              placeholder={DEFAULT_EMAIL_BUTTON_LABEL}
                              value={buttonLabel}
                            />
                          </label>
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold">
                              URL do botão
                            </span>
                            <ControlInput
                              className={inputClass}
                              maxLength={500}
                              onChange={(event) =>
                                setButtonUrl(event.target.value)
                              }
                              spellCheck={false}
                              value={buttonUrl}
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs leading-5 text-muted-foreground">
                            Use{" "}
                            <code className="rounded bg-card px-1.5 py-0.5">
                              {"{{link_convite}}"}
                            </code>{" "}
                            para o link individual de cada convidado ou informe
                            uma URL http(s).
                          </p>
                          <Button
                            onClick={resetButton}
                            size="sm"
                            type="button"
                            variant="ghost"
                          >
                            <RotateCcw />
                            Restaurar padrão
                          </Button>
                        </div>
                        {!buttonLinkValid && (
                          <p className="text-xs font-semibold text-destructive">
                            Informe uma URL válida (http ou https) ou use{" "}
                            {"{{link_convite}}"}. Valor atual:{" "}
                            {buttonLink || "vazio"}.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {pendingChecks.length > 0 && (
                    <div className="rounded-app-xl border border-app-warning/35 bg-app-warning-soft/70 p-3.5">
                      <p className="flex items-center gap-2 text-xs font-semibold text-app-warning-ink">
                        <Info aria-hidden="true" className="size-3.5" />
                        {pendingChecks.length === 1
                          ? "Falta 1 item para liberar o envio"
                          : `Faltam ${pendingChecks.length} itens para liberar o envio`}
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs leading-5 text-app-warning-ink">
                        {pendingChecks.map((check) => (
                          <li className="flex items-start gap-2" key={check.id}>
                            <span
                              aria-hidden="true"
                              className="mt-[7px] size-1.5 shrink-0 rounded-full bg-current"
                            />
                            <span>
                              {check.label}
                              {check.href ? (
                                <>
                                  {" · "}
                                  <Link
                                    className="font-semibold underline underline-offset-2"
                                    href={check.href}
                                  >
                                    {check.hrefLabel}
                                  </Link>
                                </>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-col-reverse gap-2 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-end">
                    <Button
                      onClick={() => setStep(1)}
                      type="button"
                      variant="outline"
                    >
                      <ArrowLeft />
                      Voltar
                    </Button>
                    <Button
                      disabled={
                        (!subject.trim() && !message.trim()) || !buttonLinkValid
                      }
                      onClick={openPreview}
                      type="button"
                      variant="outline"
                    >
                      <Eye />
                      Prévia
                    </Button>
                    <Button
                      disabled={!canSend}
                      onClick={() => setConfirmOpen(true)}
                      title={
                        pendingChecks.length > 0
                          ? `Envio indisponível: ${pendingChecks
                              .map((check) => check.label)
                              .join(" · ")}`
                          : undefined
                      }
                      type="button"
                    >
                      <Send />
                      {selectedRecipients.length > 1
                        ? `Enviar para ${selectedRecipients.length}`
                        : "Enviar aviso"}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>


      <Dialog onOpenChange={setPreviewOpen} open={previewOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">
              Prévia do e-mail
            </DialogTitle>
            <DialogDescription>
              Dados reais do evento
              {overview?.preview?.guestName
                ? ` e de ${overview.preview.guestName}`
                : ""}
              {previewGuestEmail ? ` (${previewGuestEmail})` : ""}. Cada
              convidado recebe a mensagem com os próprios dados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="rounded-xl bg-muted/40 px-4 py-2 text-sm">
              <span className="font-semibold">Assunto:</span>{" "}
              {previewSubject || "(sem assunto)"}
            </p>
            <iframe
              className="h-[420px] w-full rounded-xl border border-border/70 bg-white"
              sandbox=""
              srcDoc={previewHtml}
              title="Prévia do e-mail"
            />
          </div>
          <DialogFooter>
            <Button onClick={() => setPreviewOpen(false)} variant="outline">
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(nextOpen) => !sending && setConfirmOpen(nextOpen)}
        open={confirmOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">
              Confirmar envio
            </DialogTitle>
            <DialogDescription>
              O aviso será enviado agora para {selectedRecipients.length}{" "}
              convidado(s) e não pode ser cancelado depois.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3 text-sm">
            <p>
              <span className="font-semibold">Assunto:</span> {subject.trim()}
            </p>
            <p className="text-xs leading-5 text-muted-foreground">
              {buttonEnabled
                ? `Botão: ${fillVariables(buttonLabel, previewVariables)} → ${buttonLink}`
                : "Sem botão de link neste aviso."}
            </p>
            <p className="text-xs leading-5 text-muted-foreground">
              {selectedRecipients
                .slice(0, 4)
                .map((recipient) => recipient.email)
                .join(", ")}
              {selectedRecipients.length > 4
                ? ` e mais ${selectedRecipients.length - 4}`
                : ""}
            </p>
          </div>
          <DialogFooter>
            <Button
              disabled={sending}
              onClick={() => setConfirmOpen(false)}
              type="button"
              variant="outline"
            >
              Cancelar
            </Button>
            <Button
              disabled={sending}
              onClick={() => void sendBroadcast()}
              type="button"
            >
              <Send />
              {sending ? "Enviando..." : "Enviar agora"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

