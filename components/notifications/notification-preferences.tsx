"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { ControlButton, ControlSelect } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { TimePicker } from "@/components/ui/time-picker";
import type { NotificationCategory, NotificationRole } from "@/lib/notification-center/types";
import type { NotificationPreferences, NotificationPreferencesResponse } from "@/lib/notification-center/preferences-types";
import { NotificationPushDevice } from "./notification-push-device";
import { categoryLabels, notificationRequest } from "./notification-utils";
import styles from "./notification-center.module.css";

const zones = [["America/Sao_Paulo", "Brasília (São Paulo)"], ["America/Manaus", "Manaus"], ["America/Rio_Branco", "Rio Branco"], ["America/Noronha", "Fernando de Noronha"]] as const;
type Props = { role: NotificationRole; open: boolean; onOpenChange: (open: boolean) => void; onSaved: (preferences: NotificationPreferences) => void };
export function NotificationPreferencesDialog({ role, open, onOpenChange, onSaved }: Props) {
  const [response, setResponse] = useState<NotificationPreferencesResponse | null>(null), [draft, setDraft] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [error, setError] = useState(""), [attempt, setAttempt] = useState(0);
  const close = useRef<HTMLButtonElement>(null), prefix = useId();
  const [deviceBusy, setDeviceBusy] = useState(false);
  const pending = saving || deviceBusy;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    notificationRequest<NotificationPreferencesResponse>(`/api/notification-center/preferences?role=${role}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setResponse(result); setDraft(result.preferences); } })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar suas preferências."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, role, attempt]);
  async function save() {
    if (!draft || pending) return;
    if (draft.quietHours.enabled && draft.quietHours.start === draft.quietHours.end) { setError("Escolha horários diferentes para o início e o fim do período silencioso."); return; }
    setSaving(true); setError("");
    try {
      const result = await notificationRequest<NotificationPreferencesResponse>(`/api/notification-center/preferences?role=${role}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      onSaved(result.preferences); onOpenChange(false); toast.success("Preferências salvas");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar. Suas alterações continuam aqui."); }
    finally { setSaving(false); }
  }
  const timeZoneLabel = draft ? zones.find(([zone]) => zone === draft.quietHours.timeZone)?.[1] ?? draft.quietHours.timeZone : "Brasília";
  return <Dialog open={open} onOpenChange={value => { if (!pending) onOpenChange(value); }}>
    <DialogContent viewportClassName={styles.settingsViewport} className={styles.settings} showCloseButton={false} initialFocus={close}>
      <header className={styles.settingsHeader}><div><DialogTitle>Do seu jeito</DialogTitle><DialogDescription className="mt-2 leading-relaxed">Escolha como e quando receber as novidades do ConvitePlus.</DialogDescription></div><ControlButton ref={close} type="button" className={styles.iconButton} disabled={pending} aria-label="Fechar preferências" onClick={() => onOpenChange(false)}><X size={18} aria-hidden="true" /></ControlButton></header>
      <div className={styles.settingsBody}>
        {loading && <div role="status"><span className="sr-only">Carregando preferências</span><div className={styles.skeleton} /><div className={styles.skeleton} /></div>}
        {error && <div className={styles.error} role="alert">{error}{!draft && <ControlButton type="button" className={styles.textButton} onClick={() => { setLoading(true); setError(""); setAttempt(value => value + 1); }}><RefreshCw size={15} aria-hidden="true" />Tentar novamente</ControlButton>}</div>}
        {draft && response && <>
          <section className={styles.settingsSection} aria-labelledby={`${prefix}-channels`}>
            <h3 id={`${prefix}-channels`}>Onde receber</h3>
            <SettingToggle label="Notificações nos dispositivos" description="Receba avisos nos dispositivos cadastrados, mesmo com a central fechada." checked={draft.channels.push} disabled={pending || ((!response.delivery.push.available || !response.delivery.push.deviceCount) && !draft.channels.push)} onChange={push => setDraft({ ...draft, channels: { ...draft.channels, push } })} />
            <NotificationPushDevice role={role} disabled={saving} onBusyChange={setDeviceBusy} status={response.delivery.push} onStatus={push => setResponse(current => current ? { ...current, delivery: { ...current.delivery, push } } : current)} onEnrolled={() => setDraft(current => current ? { ...current, channels: { ...current.channels, push: true } } : current)} />
            <SettingToggle label="Resumo por e-mail" description="Receba um resumo das novidades não lidas no e-mail da sua conta." checked={draft.channels.email} disabled={pending || (!response.delivery.email.available && !draft.channels.email)} onChange={email => setDraft({ ...draft, channels: { ...draft.channels, email } })} />
            {!response.delivery.email.available && <p className={styles.hint}>O envio de resumos por e-mail não está disponível para esta conta neste ambiente.</p>}
            <p className={styles.hint}>Mensagens de acesso, segurança e confirmações essenciais continuam seguindo as configurações do serviço.</p>
          </section>
          <section className={styles.settingsSection} aria-labelledby={`${prefix}-categories`}>
            <h3 id={`${prefix}-categories`}>O que receber</h3>
            <p className={styles.hint}>Estas escolhas controlam os avisos enviados. O histórico completo permanece na central.</p>
            {(Object.keys(categoryLabels) as NotificationCategory[]).map(category => <SettingToggle key={category} label={categoryLabels[category]} checked={draft.categories[category]} disabled={pending} onChange={value => setDraft({ ...draft, categories: { ...draft.categories, [category]: value } })} />)}
          </section>
          <section className={styles.settingsSection} aria-labelledby={`${prefix}-quiet`}>
            <h3 id={`${prefix}-quiet`}>Seu tempo</h3>
            <SettingToggle label="Horário silencioso" description="Pause o envio de avisos neste período. As novidades continuam disponíveis na central." checked={draft.quietHours.enabled} disabled={pending} onChange={enabled => setDraft({ ...draft, quietHours: { ...draft.quietHours, enabled } })} />
            {draft.quietHours.enabled && <div className={styles.quietFields}>
              <div><label htmlFor={`${prefix}-start`}>Silenciar a partir de</label><TimePicker id={`${prefix}-start`} aria-label="Início do horário silencioso" timeZoneLabel={timeZoneLabel} value={draft.quietHours.start} required disabled={pending} onValueChange={start => setDraft({ ...draft, quietHours: { ...draft.quietHours, start } })} /></div>
              <div><label htmlFor={`${prefix}-end`}>Voltar a receber às</label><TimePicker id={`${prefix}-end`} aria-label="Fim do horário silencioso" timeZoneLabel={timeZoneLabel} value={draft.quietHours.end} required disabled={pending} onValueChange={end => setDraft({ ...draft, quietHours: { ...draft.quietHours, end } })} /></div>
              <div className={styles.timezone}><label htmlFor={`${prefix}-zone`}>Fuso horário</label><ControlSelect id={`${prefix}-zone`} className="w-full rounded-xl border border-app-line bg-app-surface px-3 py-2 text-sm" value={draft.quietHours.timeZone} disabled={pending} onChange={event => setDraft({ ...draft, quietHours: { ...draft.quietHours, timeZone: event.currentTarget.value } })}>
                {zones.map(([zone, label]) => <option key={zone} value={zone}>{label}</option>)}
                {!zones.some(([zone]) => zone === draft.quietHours.timeZone) && <option value={draft.quietHours.timeZone}>{draft.quietHours.timeZone}</option>}
              </ControlSelect></div>
            </div>}
          </section>
          <section className={styles.settingsSection} aria-labelledby={`${prefix}-organization`}>
            <h3 id={`${prefix}-organization`}>Na sua central</h3>
            <SettingToggle label="Agrupar atividades do evento" description="Reúna atualizações do mesmo evento e dia para deixar a lista mais organizada." checked={draft.groupByEvent} disabled={pending} onChange={groupByEvent => setDraft({ ...draft, groupByEvent })} />
          </section>
        </>}
      </div>
      <footer className={styles.settingsFoot}><ControlButton type="button" className={styles.action} disabled={pending} onClick={() => onOpenChange(false)}>Cancelar</ControlButton><ControlButton type="button" className={`${styles.action} ${styles.primary}`} disabled={pending || loading || !draft} onClick={() => { void save(); }}><Check size={16} aria-hidden="true" />{saving ? "Salvando…" : "Salvar preferências"}</ControlButton></footer>
    </DialogContent>
  </Dialog>;
}

function SettingToggle({ label, description, checked, disabled, onChange }: { label: string; description?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return <div className={styles.settingRow}><div><strong id={`${id}-label`}>{label}</strong>{description && <p id={`${id}-description`}>{description}</p>}</div><ControlButton type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-label`} aria-describedby={description ? `${id}-description` : undefined} className={styles.switch} disabled={disabled} onClick={() => onChange(!checked)}><span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span></ControlButton></div>;
}
