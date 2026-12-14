"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, MailQuestionMark, MailX, Pencil, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { ControlSelect } from "@/components/ui/controls";
import { useConfirmAction } from "@/components/ui/use-confirm-action";
import { PageSpinner } from "@/components/ui/page-spinner";
import { DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_DESCRIPTIONS, EMAIL_TEMPLATE_KEYS, EMAIL_TEMPLATE_LABELS, type EmailRenderVariables, type EmailTemplate, type EmailTemplateKey, type EmailTemplateMap } from "@/lib/email-notifications";
import { EmailTemplateEditorDialog, EmailTemplatePreview } from "./email-template-editor-dialog";

type Props = { eventId: string; organizer?: boolean };
type NotificationsPreview = {
  guestName: string;
  guestEmail: string | null;
  variables: Record<string, string>;
};
type NotificationsData = {
  eventName: string;
  emailTemplatesCustom: boolean;
  emailTemplates: EmailTemplateMap;
  preview: NotificationsPreview | null;
};

const TEMPLATE_ICONS = { confirmed: CalendarClock, maybe: MailQuestionMark, declined: MailX };

const SAMPLE_VARIABLES: Record<string, string> = {
  nome_convidado: "Maria",
  nome_evento: "Aniversário de 30 anos",
  data_evento: "25/12/2026",
  horario_evento: "19:00",
  local_evento: "Av. Paulista, 1000 — São Paulo, SP",
  prazo_confirmacao: "20/12/2026 23:59",
  link_convite: "https://conviteplus.online/convite/exemplo",
  link_dashboard: "https://conviteplus.online/convidado",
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


export function EventTemplatesClient({ eventId, organizer = false }: Props) {
  const router = useRouter();
  const { confirmAction, confirmationDialog } = useConfirmAction();
  const searchParams = useSearchParams();
  const requested = searchParams.get("modelo");
  const activeKey: EmailTemplateKey = EMAIL_TEMPLATE_KEYS.includes(requested as EmailTemplateKey) ? requested as EmailTemplateKey : "confirmed";
  const endpoint = organizer ? `/api/organizador/eventos/${eventId}/notificacoes` : `/api/dashboard/events/${eventId}/notifications`;
  const loginPath = organizer ? "/entrar" : "/admin/entrar";
  const eventPath = organizer ? `/organizador/eventos/${eventId}` : `/admin/eventos/${eventId}`;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [eventName, setEventName] = useState("");
  const [customizing, setCustomizing] = useState(false);
  const [stored, setStored] = useState<EmailTemplateMap>(() => cloneTemplates(DEFAULT_EMAIL_TEMPLATES));
  const [previewData, setPreviewData] = useState<NotificationsPreview | null>(null);
  const [editingKey, setEditingKey] = useState<EmailTemplateKey | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 401) { router.replace(loginPath); return; }
        const data = await response.json() as NotificationsData | { message?: string };
        if (!response.ok || !("emailTemplates" in data)) throw new Error("message" in data ? data.message ?? "Não foi possível carregar os modelos." : "Não foi possível carregar os modelos.");
        setEventName(data.eventName);
        setStored(resolveLoadedTemplates(data.emailTemplates));
        setCustomizing(data.emailTemplatesCustom);
        setPreviewData(data.preview);
        setLoadError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Não foi possível carregar os modelos.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, loginPath, router, retry]);

  const templates = customizing ? stored : DEFAULT_EMAIL_TEMPLATES;
  const previewVariables = buildPreviewVariables({ ...SAMPLE_VARIABLES, ...previewData?.variables });
  const activeTemplate = templates[activeKey];

  async function saveModel(key: EmailTemplateKey, template: EmailTemplate) {
    // Editing a standard model activates customization without reviving inactive,
    // previously stored custom messages for the other reminder types.
    const nextTemplates = customizing ? { [key]: template } : { ...cloneTemplates(DEFAULT_EMAIL_TEMPLATES), [key]: template };
    const response = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailTemplatesCustom: true, emailTemplates: nextTemplates }),
    });
    if (response.status === 401) { router.replace(loginPath); throw new Error("Sua sessão expirou. Entre novamente para salvar."); }
    const data = await response.json() as { message?: string };
    if (!response.ok) throw new Error(data.message ?? "Não foi possível salvar o modelo.");
    setStored(current => ({ ...(customizing ? current : DEFAULT_EMAIL_TEMPLATES), [key]: { ...template } }));
    setCustomizing(true);
    toast.success("Modelo salvo", { description: "As alterações valem somente para este evento." });
    setEditingKey(null);
  }

  async function restoreDefaults() {
    if (!await confirmAction("As mensagens personalizadas deste evento serão substituídas pelos modelos padrão.", { title: "Restaurar os modelos padrão?", confirmLabel: "Restaurar", destructive: true })) return;
    setResetting(true);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailTemplatesCustom: false, emailTemplates: cloneTemplates(DEFAULT_EMAIL_TEMPLATES) }),
      });
      if (response.status === 401) { router.replace(loginPath); return; }
      if (!response.ok) throw new Error("Não foi possível restaurar os modelos.");
      setCustomizing(false);
      setStored(cloneTemplates(DEFAULT_EMAIL_TEMPLATES));
      toast.success("Modelos padrão em uso");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível restaurar os modelos.");
    } finally { setResetting(false); }
  }

  return (
    <main className="min-h-[calc(100vh-68px)] bg-app-canvas">
      <div className="mx-auto w-full min-w-0 max-w-5xl px-3 pb-10 pt-4 sm:px-6 sm:pt-6">
        {!organizer && <BackLink className="mb-4" href={eventPath}>Voltar ao evento</BackLink>}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">Modelos de mensagens</h1>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{eventName ? `E-mails automáticos de “${eventName}”.` : "Personalize os e-mails automáticos deste evento."}</p>
          </div>
          {customizing && !loading && !loadError && <Button type="button" variant="ghost" size="sm" disabled={resetting || editingKey !== null} onClick={() => void restoreDefaults()}><RotateCcw /> {resetting ? "Restaurando..." : "Usar modelos padrão"}</Button>}
        </div>
        {loading ? <div className="mt-5 rounded-2xl border bg-card"><PageSpinner mode="section" label="Carregando modelos" /></div> : loadError ? <div className="mt-5 rounded-2xl border bg-card p-4"><p role="alert" className="text-sm text-muted-foreground">{loadError}</p><Button type="button" variant="outline" className="mt-3" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>Tentar novamente</Button></div> : (
          <section className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-border p-3 sm:p-4">
              <div className="min-w-0 flex-1">
                <label htmlFor="reminder-type" className="mb-1 block text-xs font-medium text-muted-foreground">Tipo de lembrete</label>
                <ControlSelect id="reminder-type" className="min-h-11 w-full max-w-md rounded-lg border border-border bg-background px-3 pr-8 text-sm font-medium" value={activeKey} disabled={resetting} onChange={event => router.replace(`${eventPath}/modelos?modelo=${event.target.value}`, { scroll: false })}>
                  {EMAIL_TEMPLATE_KEYS.map(key => <option key={key} value={key}>{EMAIL_TEMPLATE_LABELS[key]}</option>)}
                </ControlSelect>
              </div>
              <Button type="button" className="min-h-11 self-end" disabled={resetting} onClick={() => setEditingKey(activeKey)}><Pencil /> Editar modelo</Button>
            </div>
            <div className="p-3 sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  {(() => { const Icon = TEMPLATE_ICONS[activeKey]; return <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />; })()}
                  <div><h2 className="font-semibold">{EMAIL_TEMPLATE_LABELS[activeKey]}</h2><p className="text-xs leading-5 text-muted-foreground">{EMAIL_TEMPLATE_DESCRIPTIONS[activeKey]}</p></div>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{customizing && !isSameTemplate(activeTemplate, DEFAULT_EMAIL_TEMPLATES[activeKey]) ? "Personalizado" : "Padrão"}</span>
              </div>
              <EmailTemplatePreview template={activeTemplate} variables={previewVariables} />
            </div>
          </section>
        )}
      </div>
      {confirmationDialog}
      {editingKey && <EmailTemplateEditorDialog key={editingKey} templateKey={editingKey} initialTemplate={templates[editingKey]} variables={previewVariables} onClose={() => setEditingKey(null)} onSave={template => saveModel(editingKey, template)} />}
    </main>
  );
}
