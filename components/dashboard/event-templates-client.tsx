"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Eye,
  MailQuestionMark,
  MailX,
  RotateCcw,
  Save,
} from "lucide-react";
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
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_DESCRIPTIONS,
  EMAIL_TEMPLATE_KEYS,
  EMAIL_TEMPLATE_LABELS,
  EMAIL_VARIABLES,
  renderEmailTemplate,
  type EmailRenderVariables,
  type EmailTemplate,
  type EmailTemplateKey,
  type EmailTemplateMap,
} from "@/lib/email-notifications";

type Props = { eventId: string };

type NotificationsPreview = {
  guestName: string;
  guestEmail: string | null;
  variables: Record<string, string>;
};

type NotificationsData = {
  eventName: string;
  emailNotificationsEnabled: boolean;
  emailTemplatesCustom: boolean;
  emailTemplates: Record<EmailTemplateKey, EmailTemplate>;
  variables: { name: string; description: string }[];
  preview: NotificationsPreview | null;
};

const TEMPLATE_ICONS = {
  confirmed: CalendarClock,
  maybe: MailQuestionMark,
  declined: MailX,
} satisfies Record<EmailTemplateKey, typeof CalendarClock>;

const inputClass =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-70";

const textareaClass =
  "min-h-56 w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-70";

const SAMPLE_VARIABLES: Record<string, string> = {
  nome_convidado: "Maria",
  nome_evento: "Aniversário de 30 anos",
  data_evento: "25/12/2026",
  horario_evento: "19:00",
  local_evento: "Av. Paulista, 1000 — São Paulo, SP",
  prazo_confirmacao: "20/12/2026 23:59",
  link_convite: "https://conviteplus.online/convite/exemplo",
  link_dashboard: "https://conviteplus.online/guest/dashboard",
  nome_organizador: "João",
  contato_organizador: "joao@exemplo.com",
};

function cloneTemplates(source: EmailTemplateMap): EmailTemplateMap {
  return {
    confirmed: { ...source.confirmed },
    maybe: { ...source.maybe },
    declined: { ...source.declined },
  };
}

function resolveLoadedTemplates(
  templates: Record<EmailTemplateKey, EmailTemplate>,
): EmailTemplateMap {
  const resolved = cloneTemplates(DEFAULT_EMAIL_TEMPLATES);
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const stored = templates[key];
    if (stored?.subject?.trim() && stored?.body?.trim()) {
      resolved[key] = { subject: stored.subject, body: stored.body };
    }
  }
  return resolved;
}

function isSameTemplate(a: EmailTemplate, b: EmailTemplate) {
  return a.subject === b.subject && a.body === b.body;
}

function buildPreviewVariables(
  source: Record<string, string>,
): EmailRenderVariables {
  const read = (name: keyof EmailRenderVariables) =>
    source[name]?.trim() || "Não informado";
  return {
    nome_convidado: read("nome_convidado"),
    nome_evento: read("nome_evento"),
    data_evento: read("data_evento"),
    horario_evento: read("horario_evento"),
    local_evento: read("local_evento"),
    prazo_confirmacao: read("prazo_confirmacao"),
    link_convite: read("link_convite"),
    link_dashboard: read("link_dashboard"),
    nome_organizador: read("nome_organizador"),
    contato_organizador: read("contato_organizador"),
  };
}

export function EventTemplatesClient({ eventId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get("modelo");
  const activeKey: EmailTemplateKey =
    requested && (EMAIL_TEMPLATE_KEYS as readonly string[]).includes(requested)
      ? (requested as EmailTemplateKey)
      : "confirmed";

  const [loading, setLoading] = useState(true);
  const [customizing, setCustomizing] = useState(false);
  const [togglingCustom, setTogglingCustom] = useState(false);
  const [savingKey, setSavingKey] = useState<EmailTemplateKey | null>(null);
  const [eventName, setEventName] = useState("");
  const [templates, setTemplates] = useState<EmailTemplateMap>(() =>
    cloneTemplates(DEFAULT_EMAIL_TEMPLATES),
  );
  const [savedTemplates, setSavedTemplates] = useState<EmailTemplateMap>(() =>
    cloneTemplates(DEFAULT_EMAIL_TEMPLATES),
  );
  const [storedTemplates, setStoredTemplates] = useState<EmailTemplateMap>(() =>
    cloneTemplates(DEFAULT_EMAIL_TEMPLATES),
  );
  const [previewData, setPreviewData] = useState<NotificationsPreview | null>(
    null,
  );
  const [previewKey, setPreviewKey] = useState<EmailTemplateKey | null>(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch(`/api/dashboard/events/${eventId}/notifications`, {
        cache: "no-store",
      })
        .then(async (response) => {
          const data = (await response.json()) as
            | NotificationsData
            | { message?: string };
          if (response.status === 401) {
            router.replace("/login");
            return null;
          }
          if (!response.ok || !("emailTemplates" in data)) {
            throw new Error(
              !("emailTemplates" in data) && data.message
                ? data.message
                : "Não foi possível carregar os modelos.",
            );
          }
          return data;
        })
        .then((data) => {
          if (!data) return;
          setEventName(data.eventName);
          setCustomizing(data.emailTemplatesCustom);
          const stored = resolveLoadedTemplates(data.emailTemplates);
          const baseline = data.emailTemplatesCustom
            ? cloneTemplates(stored)
            : cloneTemplates(DEFAULT_EMAIL_TEMPLATES);
          setStoredTemplates(stored);
          setTemplates(baseline);
          setSavedTemplates(cloneTemplates(baseline));
          setPreviewData(data.preview ?? null);
        })
        .catch((error: unknown) => {
          toast.error("Erro ao carregar modelos", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [eventId, router]);

  const activeTemplate = templates[activeKey];
  const dirty = !isSameTemplate(activeTemplate, savedTemplates[activeKey]);
  const editingDisabled = !customizing || togglingCustom;

  function switchTab(key: EmailTemplateKey) {
    router.replace(`/dashboard/events/${eventId}/modelos?modelo=${key}`);
  }

  function updateTemplate(
    key: EmailTemplateKey,
    field: "subject" | "body",
    value: string,
  ) {
    setTemplates((current) => ({
      ...current,
      [key]: { ...current[key], [field]: value },
    }));
  }

  function loadDefaultTemplate(key: EmailTemplateKey) {
    setTemplates((current) => ({
      ...current,
      [key]: { ...DEFAULT_EMAIL_TEMPLATES[key] },
    }));
    toast.info("Modelo padrão carregado", {
      description: `Salve para aplicar ${EMAIL_TEMPLATE_LABELS[key].toLowerCase()} ao evento.`,
    });
  }


  async function saveTemplate(key: EmailTemplateKey) {
    setSavingKey(key);
    try {
      const response = await fetch(
        `/api/dashboard/events/${eventId}/notifications`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emailTemplatesCustom: true,
            emailTemplates: { [key]: templates[key] },
          }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(
          data.message ?? "Não foi possível salvar o modelo.",
        );
      }
      const saved = { ...templates[key] };
      setStoredTemplates((current) => ({ ...current, [key]: saved }));
      setSavedTemplates((current) => ({ ...current, [key]: { ...saved } }));
      setCustomizing(true);
      toast.success("Modelo salvo", {
        description: `${EMAIL_TEMPLATE_LABELS[key]} agora vale apenas para este evento.`,
      });
    } catch (error) {
      toast.error("Não foi possível salvar o modelo", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSavingKey(null);
    }
  }

  async function toggleCustomizing(next: boolean) {
    setTogglingCustom(true);
    try {
      const response = await fetch(
        `/api/dashboard/events/${eventId}/notifications`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emailTemplatesCustom: next }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(
          data.message ?? "Não foi possível atualizar a preferência.",
        );
      }
      setCustomizing(next);
      const nextTemplates = next
        ? cloneTemplates(storedTemplates)
        : cloneTemplates(DEFAULT_EMAIL_TEMPLATES);
      setTemplates(nextTemplates);
      setSavedTemplates(cloneTemplates(nextTemplates));
      toast.success(
        next
          ? "Personalização ativada"
          : "Modelos padrão do ConvitePlus em uso",
        {
          description: next
            ? "Edite cada modelo na aba correspondente e salve individualmente."
            : "Este evento voltou a usar os modelos padrão do ConvitePlus.",
        },
      );
    } catch (error) {
      toast.error("Não foi possível atualizar a preferência", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setTogglingCustom(false);
    }
  }

  function openPreview(key: EmailTemplateKey) {
    try {
      const rendered = renderEmailTemplate(
        templates[key],
        buildPreviewVariables(previewData?.variables ?? SAMPLE_VARIABLES),
      );
      setPreviewSubject(rendered.subject);
      setPreviewHtml(rendered.html);
      setPreviewKey(key);
    } catch (error) {
      toast.error("Não foi possível gerar a prévia", {
        description:
          error instanceof Error ? error.message : "Revise o modelo.",
      });
    }
  }

  return (

    <main className="min-h-[calc(100vh-68px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12">
        <Link
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
          href={`/dashboard/events/${eventId}`}
        >
          <ArrowLeft className="size-4" />
          Voltar para o evento
        </Link>

        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Notificações por e-mail
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Modelos de notificações
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {eventName
              ? `Personalize as mensagens automáticas do evento “${eventName}”.`
              : "Personalize as mensagens automáticas deste evento."}
          </p>
        </div>

        <label
          className={`mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition sm:p-5 ${
            customizing
              ? "border-primary/30 bg-primary/5"
              : "border-border/70 bg-card"
          }`}
        >
          <input
            checked={customizing}
            className="mt-1 size-4 accent-primary"
            disabled={togglingCustom || loading}
            onChange={(event) => void toggleCustomizing(event.target.checked)}
            type="checkbox"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">
              Personalizar modelos deste evento
            </span>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
              Desativado, o evento usa os modelos padrão do ConvitePlus. Ao
              personalizar, cada modelo é editado e salvo individualmente na
              própria aba.
            </span>
          </span>
          {togglingCustom && (
            <span className="ml-auto shrink-0 text-xs font-semibold text-primary">
              Salvando...
            </span>
          )}
        </label>

        {loading ? (
          <p
            className="mt-6 rounded-3xl border border-border/70 bg-card p-12 text-center text-sm text-muted-foreground"
            role="status"
          >
            Carregando modelos...
          </p>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start">
            <nav
              aria-label="Modelos de e-mail"
              className="flex gap-2 overflow-x-auto rounded-2xl border border-border/70 bg-card/80 p-2 shadow-sm lg:grid lg:gap-1.5 lg:p-3"
              role="tablist"
            >
              {EMAIL_TEMPLATE_KEYS.map((key) => {
                const Icon = TEMPLATE_ICONS[key];
                const isActive = activeKey === key;
                const isCustomized = !isSameTemplate(
                  templates[key],
                  DEFAULT_EMAIL_TEMPLATES[key],
                );
                const hasChanges = !isSameTemplate(
                  templates[key],
                  savedTemplates[key],
                );
                return (
                  <button
                    aria-selected={isActive}
                    className={`flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left transition lg:w-full lg:flex-none ${
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                    id={`template-tab-${key}`}
                    key={key}
                    onClick={() => switchTab(key)}
                    role="tab"
                    type="button"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${
                        isActive
                          ? "border-primary/30 bg-primary/10"
                          : "border-border/70 bg-background"
                      }`}
                    >
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        {EMAIL_TEMPLATE_LABELS[key]}
                      </span>
                      <span className="hidden text-xs opacity-75 lg:block">
                        {isCustomized ? "Personalizado" : "Padrão do ConvitePlus"}
                      </span>
                    </span>
                    {hasChanges && (
                      <span
                        aria-label="Alterações não salvas"
                        className="ml-auto size-2 shrink-0 rounded-full bg-amber-500"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <section
              aria-labelledby={`template-tab-${activeKey}`}
              className="min-h-[520px] rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8"
              id={`template-panel-${activeKey}`}
              role="tabpanel"
              tabIndex={0}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-4">
                <div>
                  <h2 className="font-heading text-xl font-semibold">
                    {EMAIL_TEMPLATE_LABELS[activeKey]}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {EMAIL_TEMPLATE_DESCRIPTIONS[activeKey]}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    customizing
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {customizing ? "Personalizado" : "Usando padrão"}
                </span>
              </div>

              {!customizing && (
                <p className="mt-4 rounded-2xl border border-dashed border-border bg-muted/20 p-4 text-sm leading-6 text-muted-foreground">
                  Este evento está usando os <strong>modelos padrão</strong>.
                  Ative “Personalizar modelos deste evento” para editar e salvar
                  cada modelo individualmente.
                </p>
              )}

              <div className="mt-5 space-y-5">
                <label className="block space-y-2">
                  <span className="text-sm font-semibold">Assunto</span>
                  <input
                    className={inputClass}
                    disabled={editingDisabled}
                    maxLength={300}
                    onChange={(event) =>
                      updateTemplate(activeKey, "subject", event.target.value)
                    }
                    value={activeTemplate.subject}
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold">Mensagem</span>
                  <textarea
                    className={textareaClass}
                    disabled={editingDisabled}
                    maxLength={10000}
                    onChange={(event) =>
                      updateTemplate(activeKey, "body", event.target.value)
                    }
                    value={activeTemplate.body}
                  />
                </label>

                <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
                  <p className="text-sm font-semibold">
                    Variáveis disponíveis
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {EMAIL_VARIABLES.map((variable) => (
                      <code
                        className="rounded-lg bg-card px-2 py-1 text-xs"
                        key={variable.name}
                        title={variable.description}
                      >
                        {"{{"}
                        {variable.name}
                        {"}}"}
                      </code>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-border/70 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => openPreview(activeKey)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Eye />
                    Prévia
                  </Button>
                  <Button
                    disabled={editingDisabled}
                    onClick={() => loadDefaultTemplate(activeKey)}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <RotateCcw />
                    Usar padrão
                  </Button>
                </div>
                <div className="flex flex-col items-stretch gap-1 sm:items-end">
                  <Button
                    disabled={editingDisabled || !dirty || savingKey !== null}
                    onClick={() => void saveTemplate(activeKey)}
                    type="button"
                  >
                    <Save />
                    {savingKey === activeKey
                      ? "Salvando..."
                      : "Salvar este modelo"}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {dirty ? "Alterações não salvas" : "Tudo salvo"}
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>


      <Dialog
        onOpenChange={(nextOpen) => !nextOpen && setPreviewKey(null)}
        open={previewKey !== null}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">
              Prévia do e-mail
            </DialogTitle>
            <DialogDescription>
              {previewKey ? EMAIL_TEMPLATE_LABELS[previewKey] : ""} — com os
              dados reais
              {previewData?.guestName ? ` de ${previewData.guestName}` : ""}
              {previewData?.guestEmail ? ` (${previewData.guestEmail})` : ""}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="rounded-xl bg-muted/40 px-4 py-2 text-sm">
              <span className="font-semibold">Assunto:</span> {previewSubject}
            </p>
            <iframe
              className="h-[420px] w-full rounded-xl border border-border/70 bg-white"
              sandbox=""
              srcDoc={previewHtml}
              title="Prévia do e-mail"
            />
          </div>
          <DialogFooter>
            <Button onClick={() => setPreviewKey(null)} variant="outline">
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

