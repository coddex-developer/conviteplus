"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, RotateCcw, Save } from "lucide-react";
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
  EMAIL_TEMPLATE_KEYS,
  EMAIL_TEMPLATE_LABELS,
  EMAIL_TEMPLATE_DESCRIPTIONS,
  EMAIL_VARIABLES,
  renderEmailTemplate,
  type EmailTemplate,
  type EmailTemplateKey,
} from "@/lib/email-notifications";

type Props = { eventId: string };

type NotificationsData = {
  eventName: string;
  emailNotificationsEnabled: boolean;
  emailTemplatesCustom: boolean;
  emailTemplates: Record<EmailTemplateKey, EmailTemplate>;
  variables: { name: string; description: string }[];
};

const inputClass =
  "h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10";

const SAMPLE_VARIABLES = {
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

export function EventTemplatesClient({ eventId }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [eventName, setEventName] = useState("");
  const [templatesCustom, setTemplatesCustom] = useState(false);
  const [templates, setTemplates] = useState<
    Record<EmailTemplateKey, EmailTemplate>
  >({
    confirmed: { subject: "", body: "" },
    maybe: { subject: "", body: "" },
    declined: { subject: "", body: "" },
  });
  const [variables] = useState(EMAIL_VARIABLES);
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
          setTemplatesCustom(data.emailTemplatesCustom);
          setTemplates({
            confirmed: data.emailTemplates.confirmed.subject
              ? data.emailTemplates.confirmed
              : DEFAULT_EMAIL_TEMPLATES.confirmed,
            maybe: data.emailTemplates.maybe.subject
              ? data.emailTemplates.maybe
              : DEFAULT_EMAIL_TEMPLATES.maybe,
            declined: data.emailTemplates.declined.subject
              ? data.emailTemplates.declined
              : DEFAULT_EMAIL_TEMPLATES.declined,
          });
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

  function restoreTemplate(key: EmailTemplateKey) {
    setTemplates((current) => ({
      ...current,
      [key]: { ...DEFAULT_EMAIL_TEMPLATES[key] },
    }));
    toast.success("Modelo restaurado", {
      description: `${EMAIL_TEMPLATE_LABELS[key]} voltou ao padrão.`,
    });
  }

  function openPreview(key: EmailTemplateKey) {
    try {
      const rendered = renderEmailTemplate(templates[key], SAMPLE_VARIABLES);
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

  async function save() {
    setSaving(true);
    try {
      const response = await fetch(
        `/api/dashboard/events/${eventId}/notifications`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            emailTemplatesCustom: templatesCustom,
            ...(templatesCustom ? { emailTemplates: templates } : {}),
          }),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar os modelos.");
      }
      toast.success("Modelos salvos", {
        description: "As alterações valem apenas para este evento.",
      });
    } catch (error) {
      toast.error("Não foi possível salvar os modelos", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-5xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12">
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

        {loading ? (
          <p
            className="mt-8 rounded-3xl border border-border/70 bg-card p-12 text-center text-sm text-muted-foreground"
            role="status"
          >
            Carregando modelos...
          </p>
        ) : (
          <div className="mt-8 space-y-5">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:p-5">
              <input
                checked={templatesCustom}
                className="mt-1 size-4 accent-primary"
                onChange={(event) => setTemplatesCustom(event.target.checked)}
                type="checkbox"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Personalizar modelos deste evento
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  Desativado, o evento usa os modelos padrão do ConvitePlus. Ao
                  personalizar, as alterações valem apenas para este evento.
                </span>
              </span>
            </label>

            <div className="rounded-2xl border border-border/70 bg-muted/20 p-4">
              <p className="text-sm font-semibold">Variáveis disponíveis</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {variables.map((variable) => (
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

            {!templatesCustom ? (
              <p className="rounded-2xl border border-dashed border-border bg-card/70 p-6 text-sm leading-6 text-muted-foreground">
                Este evento está usando os <strong>modelos padrão</strong>. Ative
                “Personalizar modelos deste evento” para editar as mensagens
                exclusivamente aqui.
              </p>
            ) : (
              <div className="space-y-5">
                {EMAIL_TEMPLATE_KEYS.map((key) => (
                  <section
                    className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5"
                    key={key}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">
                          {EMAIL_TEMPLATE_LABELS[key]}
                        </h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {EMAIL_TEMPLATE_DESCRIPTIONS[key]}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => openPreview(key)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Eye />
                          Prévia
                        </Button>
                        <Button
                          onClick={() => restoreTemplate(key)}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          <RotateCcw />
                          Restaurar padrão
                        </Button>
                      </div>
                    </div>
                    <label className="mt-4 block space-y-2">
                      <span className="text-sm font-semibold">Assunto</span>
                      <input
                        className={inputClass}
                        onChange={(event) =>
                          updateTemplate(key, "subject", event.target.value)
                        }
                        value={templates[key].subject}
                      />
                    </label>
                    <label className="mt-4 block space-y-2">
                      <span className="text-sm font-semibold">Mensagem</span>
                      <textarea
                        className="min-h-44 w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10"
                        onChange={(event) =>
                          updateTemplate(key, "body", event.target.value)
                        }
                        value={templates[key].body}
                      />
                    </label>
                  </section>
                ))}
              </div>
            )}

            <div className="flex justify-end border-t border-border/70 pt-5">
              <Button disabled={saving} onClick={() => void save()} size="lg">
                <Save />
                {saving ? "Salvando..." : "Salvar modelos"}
              </Button>
            </div>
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
              {previewKey ? EMAIL_TEMPLATE_LABELS[previewKey] : ""} — os valores
              abaixo são apenas exemplos.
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

