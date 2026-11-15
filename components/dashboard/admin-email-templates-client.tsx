"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, RotateCcw, Save } from "lucide-react";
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

type SettingsPayload = {
  email?: unknown;
  templates: Record<EmailTemplateKey, EmailTemplate>;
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

export function AdminEmailTemplatesClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<Record<EmailTemplateKey, EmailTemplate>>({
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
      fetch("/api/dashboard/email-settings", { cache: "no-store" })
        .then(async (response) => {
          const data = (await response.json()) as
            | SettingsPayload
            | { message?: string };
          if (response.status === 401) {
            router.replace("/login");
            return null;
          }
          if (!response.ok || !("templates" in data)) {
            throw new Error(
              !("templates" in data) && data.message
                ? data.message
                : "Não foi possível carregar os modelos.",
            );
          }
          return data;
        })
        .then((data) => {
          if (!data) return;
          setTemplates({
            confirmed: data.templates.confirmed,
            maybe: data.templates.maybe,
            declined: data.templates.declined,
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
  }, [router]);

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
      const response = await fetch("/api/dashboard/email-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates }),
      });
      const data = (await response.json()) as { message?: string };
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar os modelos.");
      }
      toast.success("Modelos salvos", {
        description:
          "As alterações passam a valer para os eventos que usam os modelos padrão.",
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
    <div className="space-y-7">
      <div>
        <h2 className="font-heading text-xl font-semibold">Modelos de notificações</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Personalize o assunto e o conteúdo dos e-mails automáticos. Use as
          variáveis entre chaves duplas — elas são substituídas pelos dados
          reais do evento e do convidado.
        </p>
      </div>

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

      {loading ? (
        <p className="py-12 text-center text-sm text-muted-foreground" role="status">
          Carregando modelos...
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
                  <h3 className="font-semibold">{EMAIL_TEMPLATE_LABELS[key]}</h3>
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

          <div className="flex justify-end border-t border-border/70 pt-5">
            <Button disabled={saving} onClick={() => void save()} size="lg">
              <Save />
              {saving ? "Salvando..." : "Salvar modelos"}
            </Button>
          </div>
        </div>
      )}

      <Dialog onOpenChange={(open) => !open && setPreviewKey(null)} open={previewKey !== null}>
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
    </div>
  );
}

