"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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

type Props = {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

type NotificationsData = {
  emailNotificationsEnabled: boolean;
  emailTemplatesCustom: boolean;
  emailTemplates: Record<EmailTemplateKey, EmailTemplate>;
  globalTemplates: Record<EmailTemplateKey, EmailTemplate>;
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

export function EventEmailNotificationsDialog({
  eventId,
  open,
  onOpenChange,
  onSaved,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [templatesCustom, setTemplatesCustom] = useState(false);
  const [templates, setTemplates] = useState<
    Record<EmailTemplateKey, EmailTemplate>
  >({
    confirmed: { subject: "", body: "" },
    maybe: { subject: "", body: "" },
    declined: { subject: "", body: "" },
  });
  const [globalTemplates, setGlobalTemplates] = useState<
    Record<EmailTemplateKey, EmailTemplate>
  >(DEFAULT_EMAIL_TEMPLATES);
  const [variables] = useState(EMAIL_VARIABLES);
  const [previewKey, setPreviewKey] = useState<EmailTemplateKey | null>(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch(`/api/dashboard/events/${eventId}/notifications`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as
          | NotificationsData
          | { message?: string };
        if (response.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!response.ok || !("emailNotificationsEnabled" in data)) {
          throw new Error(
            !("emailNotificationsEnabled" in data) && data.message
              ? data.message
              : "Não foi possível carregar as notificações.",
          );
        }
        return data;
      })
      .then((data) => {
        if (!data || !active) return;
        setNotificationsEnabled(data.emailNotificationsEnabled);
        setTemplatesCustom(data.emailTemplatesCustom);
        setTemplates({
          confirmed: data.emailTemplates.confirmed.subject
            ? data.emailTemplates.confirmed
            : data.globalTemplates.confirmed,
          maybe: data.emailTemplates.maybe.subject
            ? data.emailTemplates.maybe
            : data.globalTemplates.maybe,
          declined: data.emailTemplates.declined.subject
            ? data.emailTemplates.declined
            : data.globalTemplates.declined,
        });
        setGlobalTemplates(data.globalTemplates);
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast.error("Não foi possível carregar as notificações", {
          description:
            error instanceof Error ? error.message : "Feche e abra novamente.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, open, router]);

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

  function restoreToGlobal(key: EmailTemplateKey) {
    setTemplates((current) => ({
      ...current,
      [key]: { ...globalTemplates[key] },
    }));
    toast.success("Modelo restaurado", {
      description: `${EMAIL_TEMPLATE_LABELS[key]} voltou ao modelo padrão.`,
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
            emailNotificationsEnabled: notificationsEnabled,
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
        throw new Error(data.message ?? "Não foi possível salvar.");
      }
      toast.success("Notificações do evento atualizadas");
      onOpenChange(false);
      onSaved();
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
    <>
      <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90dvh] sm:max-w-2xl">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Comunicação do evento
          </p>
          <DialogTitle className="font-heading text-2xl font-semibold">
            Notificações por e-mail
          </DialogTitle>
          <DialogDescription>
            Controle individualmente os envios automáticos deste evento.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="py-12 text-center text-sm text-muted-foreground" role="status">
            Carregando notificações...
          </p>
        ) : (
          <div className="space-y-5">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 p-4">
              <input
                checked={notificationsEnabled}
                className="mt-1 size-4 accent-primary"
                onChange={(event) => setNotificationsEnabled(event.target.checked)}
                type="checkbox"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Ativar notificações automáticas
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {notificationsEnabled
                    ? "Os e-mails deste evento serão enviados automaticamente."
                    : "Nenhum e-mail automático será enviado para este evento."}
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/70 p-4">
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
                  Desativado, o evento usa os modelos padrão das configurações
                  gerais. Ao personalizar, as alterações valem apenas para este
                  evento.
                </span>
              </span>
            </label>

            {templatesCustom && (
              <div className="space-y-4 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                <div className="flex flex-wrap gap-2">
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
                {EMAIL_TEMPLATE_KEYS.map((key) => (
                  <section
                    className="rounded-xl border border-border/70 bg-card p-4"
                    key={key}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold">
                          {EMAIL_TEMPLATE_LABELS[key]}
                        </h4>
                        <p className="text-xs text-muted-foreground">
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
                          onClick={() => restoreToGlobal(key)}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          <RotateCcw />
                          Padrão
                        </Button>
                      </div>
                    </div>
                    <label className="mt-3 block space-y-2">
                      <span className="text-sm font-semibold">Assunto</span>
                      <input
                        className={inputClass}
                        onChange={(event) =>
                          updateTemplate(key, "subject", event.target.value)
                        }
                        value={templates[key].subject}
                      />
                    </label>
                    <label className="mt-3 block space-y-2">
                      <span className="text-sm font-semibold">Mensagem</span>
                      <textarea
                        className="min-h-36 w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10"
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

            <DialogFooter className="pt-2">
              <Button
                onClick={() => onOpenChange(false)}
                type="button"
                variant="outline"
              >
                Cancelar
              </Button>
              <Button disabled={saving} onClick={() => void save()} type="button">
                {saving ? "Salvando..." : "Salvar notificações"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>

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
              {previewKey ? EMAIL_TEMPLATE_LABELS[previewKey] : ""} — valores de
              exemplo.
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
    </>
  );
}


