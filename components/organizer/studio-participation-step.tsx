"use client";

import type { StudioDraft as Draft } from "@/lib/studio-draft-types";
import type { EventScheduleIssue } from "@/lib/event-schedule";
import { ControlInput } from "@/components/ui/controls";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { MarkdownTextarea } from "@/components/ui/markdown-textarea";
import { Trash2, UsersRound } from "lucide-react";
import { inputId } from "./studio-publication-fields";

type Props = {
  draft: Draft;
  update: (next: Partial<Draft>) => void;
  today: string;
  currentTime: string;
  scheduleIssue: EventScheduleIssue | null;
  companionIssue: string;
  updateDeadlineDate: (date: string) => void;
  updateDeadlineTime: (time: string) => void;
  addQuestion: () => void;
};

export function StudioParticipationStep({ draft, update, today, currentTime, scheduleIssue, companionIssue, updateDeadlineDate, updateDeadlineTime, addQuestion }: Props) {
  return (
    <>
    <section className="studio-details-panel">
      <div className="studio-form-intro"><span className="studio-form-intro-icon"><UsersRound aria-hidden="true" className="size-5" /></span><div className="min-w-0"><h2 className="!text-base">Participação</h2><p className="text-xs text-app-ink-muted">Defina como os convidados irão responder ao convite.</p></div></div>
      <label className="studio-toggle studio-option-row"><ControlInput type="checkbox" checked={Boolean(draft.rsvpDeadline)} onChange={event => event.target.checked ? updateDeadlineDate(draft.dateOfEvent) : update({ rsvpDeadline: "" })} disabled={!draft.dateOfEvent} /><span><span className="block">Definir prazo de resposta</span><span className="block text-xs font-normal text-app-ink-muted">Limita até quando os convidados podem responder ao convite.</span></span></label>
      {draft.rsvpDeadline && (<div className="studio-schedule-grid">
          <Field
            error={scheduleIssue?.field === "rsvpDeadline" ? scheduleIssue.message : undefined}
            htmlFor={inputId("deadline-date")}
            label="Data-limite"
          >
            <DatePicker
              compact
              allowClear
              disabled={!draft.dateOfEvent}
              id={inputId("deadline-date")}
              invalid={scheduleIssue?.field === "rsvpDeadline"}
              label="Escolha a data-limite de confirmação"
              max={draft.dateOfEvent || undefined}
              min={today}
              onChange={updateDeadlineDate}
              placeholder="dd/mm/aaaa"
              value={draft.rsvpDeadline.slice(0, 10)}
            />
          </Field>
          <Field htmlFor={inputId("deadline-time")} label="Horário-limite">
            <TimePicker
              aria-invalid={scheduleIssue?.field === "rsvpDeadline"}
              disabled={!draft.rsvpDeadline}
              id={inputId("deadline-time")}
              min={draft.rsvpDeadline.slice(0, 10) === today ? currentTime : undefined}
              max={draft.rsvpDeadline.slice(0, 10) === draft.dateOfEvent ? draft.timeOfEvent || undefined : undefined}
              onValueChange={updateDeadlineTime}
              className="min-w-0 px-2 h-11" value={draft.rsvpDeadline.slice(11, 16)}
            />
          </Field>
        </div>)}
    </section>
    <section className="studio-details-panel">
      <h2>Participação dos convidados</h2>
      <div className="studio-tab-panel studio-participation-options">
        <label className="studio-toggle studio-option-row studio-switch-row">
          <ControlInput checked={draft.allowCompanions} onChange={(event) => update({ allowCompanions: event.target.checked })} type="checkbox" />
          <span><span className="block">Permitir acompanhantes</span><span className="block text-xs font-normal text-app-ink-muted">Autoriza convidados a informar outras pessoas que irão com eles.</span></span>
        </label>
        {draft.allowCompanions && (
          <div className="studio-participation-box">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field htmlFor={inputId("companionLimit")} label="Limite total de pessoas" error={companionIssue || undefined} hint="Inclui o convidado principal, adultos e crianças.">
                <Input id={inputId("companionLimit")} max={101} min={1} onChange={(event) => update({ maxCompanionsPerGuest: event.target.value === "" ? null : Math.max(0, Number(event.target.value) - 1) })} type="number" value={draft.maxCompanionsPerGuest == null ? "" : draft.maxCompanionsPerGuest + 1} />
              </Field>
              <Field htmlFor={inputId("companionPolicy")} label="Quem pode acompanhar">
                <Select id={inputId("companionPolicy")} onChange={(event) => update({ companionPolicy: event.target.value as Draft["companionPolicy"] })} value={draft.companionPolicy}>
                  <option value="anyone">Qualquer pessoa</option>
                  <option value="family">Cônjuge e filhos</option>
                  <option value="custom">Regra personalizada</option>
                  <option value="none">Sem aviso</option>
                </Select>
              </Field>
            </div>
            {draft.companionPolicy === "custom" && (
              <Field htmlFor={inputId("companionNotice")} label="Regra personalizada">
                <MarkdownTextarea id={inputId("companionNotice")} label="Regra personalizada" hideLabel maxLength={2000} onChange={companionNotice => update({ companionNotice })} value={draft.companionNotice} />
              </Field>
            )}
          </div>
        )}
        <div className="studio-checks studio-participation-options">
          <label className="studio-option-row studio-switch-row"><ControlInput checked={draft.allowRsvpChanges} onChange={(event) => update({ allowRsvpChanges: event.target.checked })} type="checkbox" /><span><span className="block">Permitir alterar a resposta</span><span className="block text-xs font-normal text-app-ink-muted">Permite revisar uma confirmação de presença já enviada.</span></span></label>
          <label className="studio-option-row studio-switch-row"><ControlInput checked={draft.allowOpenList} onChange={(event) => update({ allowOpenList: event.target.checked })} type="checkbox" /><span><span className="block">Receber pedidos na lista aberta</span><span className="block text-xs font-normal text-app-ink-muted">Permite receber solicitações de pessoas que ainda não estão na lista de convidados.</span></span></label>
         </div>
        <details className="studio-advanced">
          <summary>Perguntas personalizadas · {draft.design.questions.length}/5</summary>
          <div className="studio-advanced__body">
            <Button disabled={draft.design.questions.length >= 5} onClick={addQuestion} size="sm" type="button" variant="outline">Adicionar pergunta</Button>
            {draft.design.questions.map((question, index) => (
              <div className="studio-repeatable" key={question.id}>
                <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                  <Field htmlFor={inputId(`question-${question.id}`)} label={`Pergunta ${index + 1}`}>
                    <Input id={inputId(`question-${question.id}`)} maxLength={160} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, prompt: event.target.value } : item) } })} value={question.prompt} />
                  </Field>
                  <Field htmlFor={inputId(`question-type-${question.id}`)} label="Resposta">
                    <Select id={inputId(`question-type-${question.id}`)} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, type: event.target.value as "text" | "choice", options: event.target.value === "choice" ? ["Sim", "Não"] : [] } : item) } })} value={question.type}>
                      <option value="text">Texto livre</option>
                      <option value="choice">Escolha</option>
                    </Select>
                  </Field>
                </div>
                {question.type === "choice" && (
                  <Field htmlFor={inputId(`question-options-${question.id}`)} label="Opções, separadas por vírgula">
                    <Input id={inputId(`question-options-${question.id}`)} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, options: event.target.value.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 6) } : item) } })} value={question.options.join(", ")} />
                  </Field>
                )}
                <div className="flex items-center justify-between gap-3">
                  <label className="studio-toggle"><ControlInput checked={question.required} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item) } })} type="checkbox" />Obrigatória</label>
                  <Button aria-label={`Remover pergunta ${index + 1}`} onClick={() => update({ design: { ...draft.design, questions: draft.design.questions.filter(({ id }) => id !== question.id) } })} size="icon" type="button" variant="ghost"><Trash2 /></Button>
                </div>
              </div>
            ))}
          </div>
        </details>
        <small className="text-app-ink-muted">Limites, permissões e demais regras continuam validados pelo servidor.</small>
       </div>
     </section>
     <section className="studio-details-panel">
       <h2>Blocos visíveis no convite</h2>
       <p className="text-sm text-app-ink-muted">Escolha quais informações serão exibidas aos convidados. Desativar um bloco não apaga os dados preenchidos.</p>
       <fieldset id={inputId("visible-blocks")} tabIndex={-1} className="grid min-w-0 gap-3">
         <legend className="sr-only">Informações exibidas no convite</legend>
         {([
           ["message", "Mensagem e descrição", "Exibe a mensagem aos convidados e a descrição do evento, quando preenchidas."],
           ["schedule", "Data e horário", "Exibe a data, o horário e a contagem regressiva conforme o modo de data escolhido."],
           ["venue", "Local do evento", "Exibe o endereço e, quando disponível, o link de localização."],
         ] as const).map(([block, label, description]) => (
           <label key={block} className="flex min-w-0 items-start gap-3 rounded-app-xl border border-app-line p-3">
             <ControlInput
               className="mt-1 shrink-0"
               checked={draft.design.blocks.includes(block)}
               disabled={draft.design.blocks.length === 1 && draft.design.blocks.includes(block)}
               onChange={(event) => update({
                 design: {
                   ...draft.design,
                   blocks: event.target.checked
                     ? [...draft.design.blocks, block]
                     : draft.design.blocks.filter((item) => item !== block),
                 },
               })}
               type="checkbox"
             />
             <span className="min-w-0">
               <span className="block text-sm font-semibold">{label}</span>
               <span className="mt-1 block text-xs leading-relaxed text-app-ink-muted">{description}</span>
             </span>
           </label>
         ))}
       </fieldset>
       <p className="text-xs text-app-ink-muted">Mantenha pelo menos um bloco visível. As opções de participação e confirmação de presença não são alteradas por estes seletores.</p>
     </section>
   </>
  );
}
