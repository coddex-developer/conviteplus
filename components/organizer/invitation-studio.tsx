"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Eye, Pencil } from "lucide-react";
import { InvitationView } from "@/components/invitation-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { DEFAULT_INVITATION_DESIGN, INVITATION_BLOCKS, invitationDesignForClient, type InvitationDesign } from "@/lib/invitation-design";

const steps = ["A ocasião", "Informações", "Estilo", "Personalização", "Convidados", "Revisão"] as const;
const blockNames = { message: "Mensagem", schedule: "Data e horário", venue: "Local" };
const colors = [
  { value: undefined, label: "Do modelo", style: "bg-app-surface-muted" },
  { value: "classic", label: "Dourado", style: "bg-amber-400" },
  { value: "celebration", label: "Rosa", style: "bg-fuchsia-500" },
  { value: "garden", label: "Verde", style: "bg-emerald-500" },
] as const;
const previewSizes = [
  { label: "Celular", width: 390 },
  { label: "Tablet", width: 768 },
  { label: "Desktop", width: 1024 },
] as const;
const templates = [
  { template: "classic", label: "Clássico", title: "Marina & André", subtitle: "Celebre com a gente", message: "Queremos você ao nosso lado nesse dia tão especial." },
  { template: "celebration", label: "Celebração", title: "Aniversário da Bia", subtitle: "Uma noite para celebrar", message: "Prepare-se para uma noite de música, abraços e boas histórias." },
  { template: "garden", label: "Jardim", title: "Chá da Helena", subtitle: "Uma nova alegria", message: "Venha celebrar a chegada da Helena com a gente." },
] as const;

type Draft = {
  eventName: string; dateOfEvent: string; timeOfEvent: string; addressOfEvent: string;
  city: string; state: string; image: string; locationUrl: string;
  allowCompanions: boolean; maxCompanionsPerGuest: number | null;
  allowRsvpChanges: boolean; allowOpenList: boolean; rsvpDeadline: string;
  companionPolicy: "family" | "anyone" | "custom" | "none"; companionNotice: string;
  design: InvitationDesign;
};

const emptyDraft: Draft = {
  eventName: "", dateOfEvent: "", timeOfEvent: "", addressOfEvent: "", city: "", state: "",
  image: "", locationUrl: "", allowCompanions: false, maxCompanionsPerGuest: null,
  allowRsvpChanges: true, allowOpenList: true, rsvpDeadline: "",
  companionPolicy: "anyone", companionNotice: "", design: DEFAULT_INVITATION_DESIGN,
};
const detailFields = [
  ["dateOfEvent", "Data", "date"], ["timeOfEvent", "Horário", "time"],
  ["addressOfEvent", "Endereço", "text"], ["city", "Cidade", "text"], ["state", "Estado", "text"],
] as const;

export function InvitationStudio({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const storageKey = "conviteplus:invitation-draft:" + organizationId;
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [preview, setPreview] = useState(false);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [previewWidth, setPreviewWidth] = useState<number>(1024);
  const [ready, setReady] = useState(false);
  const [localSaved, setLocalSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const sample = templates.find(({ template }) => template === draft.design.template) ?? templates[0];
  const previewEvent = {
    _id: "draft",
    invitationDesign: { ...draft.design, subtitle: draft.design.subtitle || (step === 0 ? sample.subtitle : ""), message: draft.design.message || (step === 0 ? sample.message : "") },
    eventName: draft.eventName || sample.title, dateOfEvent: draft.dateOfEvent || "2027-08-21",
    timeOfEvent: draft.timeOfEvent || "18:00", addressOfEvent: draft.addressOfEvent || "Rua do Jardim, 120",
    city: draft.city || "São Paulo", state: draft.state || "SP",
    image: draft.image.trim().startsWith("https://") ? draft.image.trim() : "/images/logo.png",
    allowCompanions: draft.allowCompanions, maxCompanionsPerGuest: null,
    allowOpenList: true, allowRsvpChanges: true,
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { draft?: Draft; step?: number; furthestStep?: number } | null;
        const design = invitationDesignForClient(saved?.draft?.design);
        if (saved?.draft && design && detailFields.every(([field]) => typeof saved.draft?.[field] === "string") &&
          typeof saved.draft.eventName === "string" && typeof saved.draft.image === "string") {
          setDraft({
            ...emptyDraft,
            ...saved.draft,
            locationUrl: typeof saved.draft.locationUrl === "string" ? saved.draft.locationUrl : "",
            maxCompanionsPerGuest: typeof saved.draft.maxCompanionsPerGuest === "number" ? saved.draft.maxCompanionsPerGuest : null,
            allowRsvpChanges: saved.draft.allowRsvpChanges !== false,
            allowOpenList: saved.draft.allowOpenList !== false,
            rsvpDeadline: typeof saved.draft.rsvpDeadline === "string" ? saved.draft.rsvpDeadline : "",
            companionPolicy: saved.draft.companionPolicy ?? "anyone",
            companionNotice: typeof saved.draft.companionNotice === "string" ? saved.draft.companionNotice : "",
            design,
          });
          const restoredStep = typeof saved.step === "number" && Number.isInteger(saved.step) && saved.step >= 0 && saved.step < steps.length ? saved.step : 0;
          const restoredFurthest = typeof saved.furthestStep === "number" && Number.isInteger(saved.furthestStep) && saved.furthestStep < steps.length
            ? Math.max(restoredStep, saved.furthestStep) : restoredStep;
          setStep(restoredStep);
          setFurthestStep(restoredFurthest);
        }
      } catch {
        // The event can still be saved directly to the server.
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ draft, step, furthestStep }));
        setLocalSaved(true);
      } catch {
        setLocalSaved(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, step, furthestStep, ready, storageKey]);

  function update(next: Partial<Draft>) {
    setLocalSaved(false);
    setFurthestStep(step);
    setDraft((current) => ({ ...current, ...next }));
  }

  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPreview(false);
    if (step < 5) {
      setFurthestStep((current) => Math.max(current, step + 1));
      setStep(step + 1);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/organizador/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          image: draft.image.trim() || "/images/logo.png",
          rsvpDeadline: draft.rsvpDeadline ? new Date(draft.rsvpDeadline).toISOString() : null,
        }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const result = await response.json();
      if (!response.ok || !result.event?._id) throw new Error(result.message ?? "Não foi possível salvar o convite.");
      try { localStorage.removeItem(storageKey); } catch { /* Storage can be unavailable. */ }
      router.replace("/organizador/eventos/" + result.event._id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o convite.");
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:pb-0">
      <header className="relative overflow-hidden rounded-[1.75rem] border border-app-line bg-app-brand-soft px-5 py-5 sm:px-7 sm:py-6">
        <div aria-hidden="true" className="absolute -right-12 -top-16 size-48 rounded-full border-[24px] border-app-brand/8" />
        <Link href="/organizador/eventos" className="relative text-sm font-semibold text-app-brand-ink underline-offset-4 hover:underline">← Meus eventos</Link>
        <div className="relative mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-app-brand-ink uppercase">ConvitePlus Studio</p>
            <h1 className="mt-1 font-heading text-3xl font-semibold tracking-tight text-[#213964] sm:text-4xl">Crie seu convite</h1>
          </div>
          <span className="rounded-full bg-white/75 px-3 py-1.5 text-xs font-medium text-app-success-ink">
            {localSaved ? "Rascunho salvo neste navegador" : "Salvando alterações…"}
          </span>
        </div>
      </header>
      <ol aria-label="Etapas da criação" className="grid grid-cols-3 gap-1 rounded-[1.25rem] border border-app-line bg-app-surface p-2 sm:grid-cols-6 sm:p-3">
        {steps.map((label, index) => {
          const current = index === step;
          const completed = index < furthestStep && !current;
          return (
            <li key={label} className="relative min-w-0 text-center" aria-current={current ? "step" : undefined}>
              {index < steps.length - 1 && (
                <span aria-hidden="true" className={`absolute top-6 left-1/2 h-0.5 w-full ${index < furthestStep ? "bg-app-success" : "bg-app-line"}`} />
              )}
              <button type="button" disabled={!ready || saving || index > furthestStep}
                onClick={() => { setError(""); setPreview(false); setStep(index); }}
                className={`relative mx-auto flex min-h-16 max-w-full flex-col items-center gap-1 rounded-app-md px-0.5 pt-1 text-[10px] leading-tight focus-visible:outline-2 focus-visible:outline-app-ring sm:min-w-24 sm:px-2 sm:text-xs ${current ? "bg-app-brand-soft font-semibold text-app-brand-ink" : "text-app-ink-muted"}`}>
                <span aria-hidden="true" className={`grid size-10 place-items-center rounded-full border text-sm font-semibold tabular-nums ${completed ? "border-app-success bg-app-success text-white" : current ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line bg-app-surface"}`}>
                  {completed ? <Check className="size-5" /> : index + 1}
                </span>
                <span>{label}{completed && <span className="sr-only">, concluída</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <Dialog open={mobilePreview} onOpenChange={setMobilePreview}>
        <div role="group" aria-label="Exibição do convite"
          className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-full border border-app-line bg-app-surface p-1 shadow-app-md sm:hidden">
          <Button type="button" className="min-h-11 rounded-full px-4" variant={mobilePreview ? "ghost" : "default"} aria-pressed={!mobilePreview} onClick={() => setMobilePreview(false)}>
            <Pencil aria-hidden="true" /> Editar
          </Button>
          <DialogTrigger render={<Button type="button" className="min-h-11 rounded-full px-4" variant={mobilePreview ? "default" : "ghost"} />}>
            <Eye aria-hidden="true" /> Prévia
          </DialogTrigger>
        </div>
        <DialogContent showCloseButton={false}
          className="inset-x-0 top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-b-none p-0 pb-[env(safe-area-inset-bottom)] sm:max-w-none motion-reduce:animate-none">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-app-line bg-app-surface px-4 py-3">
            <DialogTitle>Prévia do convite</DialogTitle>
            <DialogDescription className="sr-only">Confira o convite e volte à edição quando terminar.</DialogDescription>
            <DialogClose render={<Button type="button" variant="outline" className="min-h-11 shrink-0" />}>Voltar à edição</DialogClose>
          </div>
          <InvitationView previewEvent={previewEvent} />
        </DialogContent>
      </Dialog>
      <div role="group" aria-label="Exibição do convite" className="hidden w-fit gap-1 rounded-full border border-app-line bg-app-surface p-1 sm:flex">
        <Button type="button" className="min-h-11 rounded-full px-4" variant={preview ? "ghost" : "default"} aria-pressed={!preview} onClick={() => setPreview(false)}><Pencil aria-hidden="true" /> Editar</Button>
        <Button type="button" className="min-h-11 rounded-full px-4" variant={preview ? "default" : "ghost"} aria-pressed={preview} onClick={() => setPreview(true)}><Eye aria-hidden="true" /> Prévia<span className="hidden sm:inline"> completa</span></Button>
      </div>
      <div className={preview ? "grid gap-5" : "grid items-start gap-5 lg:grid-cols-2"}>
        <form onSubmit={next} className={preview ? "sm:hidden" : ""}>
          <fieldset disabled={!ready || saving} className="space-y-5 rounded-app-xl border border-app-line bg-app-surface p-5 sm:p-6">
            {step === 0 && <>
              <legend className="sr-only">A ocasião</legend>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Comece pelo motivo da celebração</p>
              <h2 className="font-heading text-2xl font-semibold">Qual evento vamos criar?</h2>
              <Field htmlFor="studio-title" label="Nome do evento" required>
                <Input id="studio-title" required maxLength={120} value={draft.eventName} onChange={(e) => update({ eventName: e.target.value })} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                {templates.map(({ template, label, title }) => (
                  <label key={template} className="cursor-pointer rounded-[1.25rem] border border-app-line bg-app-surface p-3 transition has-[:checked]:border-app-brand has-[:checked]:bg-app-brand-soft">
                    <input className="sr-only" type="radio" name="template" checked={draft.design.template === template}
                      onChange={() => update({ design: { ...draft.design, template } })} />
                    <span className={`block aspect-[1.35] rounded-[0.9rem] ${template === "classic" ? "bg-[#e6dfca]" : template === "celebration" ? "bg-app-accent-soft" : "bg-app-success-soft"}`} />
                    <strong className="mt-3 block text-sm">{label}</strong>
                    <span className="mt-1 block text-xs text-app-ink-muted">{title}</span>
                  </label>
                ))}
              </div>
            </>}
            {step === 1 && <>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Quando e onde</p>
              <h2 className="font-heading text-2xl font-semibold">Informações do evento</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {detailFields.map(([field, label, type]) => <Field key={field} htmlFor={"studio-" + field} label={label} required>
                  <Input id={"studio-" + field} type={type} required maxLength={160} value={draft[field]} onChange={(e) => update({ [field]: e.target.value })} />
                </Field>)}
              </div>
              <Field htmlFor="studio-location" label="Link do Google Maps"><Input id="studio-location" type="url" value={draft.locationUrl} onChange={(e) => update({ locationUrl: e.target.value })} /></Field>
            </>}
            {step === 2 && <>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Estilo e modelo</p>
              <h2 className="font-heading text-2xl font-semibold">Escolha a aparência</h2>
              <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <legend className="mb-2 text-sm font-semibold">Paleta de cores</legend>
                {colors.map(({ value, label, style }) => (
                  <button key={label} type="button" aria-pressed={draft.design.accent === value}
                    onClick={() => update({ design: { ...draft.design, accent: value } })}
                    className={`flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm ${draft.design.accent === value ? "border-app-brand bg-app-brand-soft text-app-brand-ink" : "border-app-line bg-app-surface"}`}>
                    <span aria-hidden="true" className={`size-5 rounded-full border border-app-line ${style}`} />{label}
                  </button>
                ))}
              </fieldset>
              <Dialog>
                <DialogTrigger render={<Button type="button" variant="outline" />}>Escolher modelo: {sample.label}</DialogTrigger>
                <DialogContent className="max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none">
                  <DialogTitle>Modelos de convite</DialogTitle>
                  <DialogDescription>Escolha o modelo visual do convite.</DialogDescription>
                  <div className="grid gap-2">
                    {templates.map(({ template, label, title }) => (
                      <DialogClose key={template} render={<Button type="button" className="min-h-12 justify-start" variant={draft.design.template === template ? "secondary" : "outline"} />}
                        onClick={() => update({ design: { ...draft.design, template } })}>{label} · {title}</DialogClose>
                    ))}
                  </div>
                </DialogContent>
              </Dialog>
            </>}
            {step === 3 && <>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Personalização premium</p>
              <h2 className="font-heading text-2xl font-semibold">Dê seu toque pessoal</h2>
              <Field htmlFor="studio-subtitle" label="Subtítulo"><Input id="studio-subtitle" maxLength={120} value={draft.design.subtitle} onChange={(e) => update({ design: { ...draft.design, subtitle: e.target.value } })} /></Field>
              <Field htmlFor="studio-message" label="Mensagem do convite"><Textarea id="studio-message" maxLength={1200} value={draft.design.message} onChange={(e) => update({ design: { ...draft.design, message: e.target.value } })} /></Field>
              <Field htmlFor="studio-cover" label="Imagem de capa HTTPS"><Input id="studio-cover" type="url" pattern="https://.+" value={draft.image} onChange={(e) => update({ image: e.target.value })} /></Field>
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-semibold">Blocos do convite</legend>
                {INVITATION_BLOCKS.map((block) => {
                  const checked = draft.design.blocks.includes(block);
                  return <label className="flex min-h-11 items-center gap-3 rounded-full border border-app-line px-3 text-sm" key={block}>
                    <input type="checkbox" checked={checked} disabled={checked && draft.design.blocks.length === 1}
                      onChange={() => update({ design: { ...draft.design, blocks: checked
                        ? draft.design.blocks.filter((item) => item !== block) : [...draft.design.blocks, block] } })} />
                    {blockNames[block]}
                  </label>;
                })}
              </fieldset>
            </>}
            {step === 4 && <>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Convidados e confirmações</p>
              <h2 className="font-heading text-2xl font-semibold">Como as respostas serão recebidas?</h2>
              <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                <input type="checkbox" checked={draft.allowOpenList} onChange={(e) => update({ allowOpenList: e.target.checked })} /> Permitir solicitação pela lista aberta
              </label>
              <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                <input type="checkbox" checked={draft.allowRsvpChanges} onChange={(e) => update({ allowRsvpChanges: e.target.checked })} /> Permitir alterar a confirmação
              </label>
              <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                <input type="checkbox" checked={draft.allowCompanions} onChange={(e) => update({ allowCompanions: e.target.checked })} /> Permitir acompanhantes
              </label>
              {draft.allowCompanions && <Field htmlFor="studio-companions" label="Máximo de acompanhantes por convidado">
                <Input id="studio-companions" type="number" min={0} max={100} value={draft.maxCompanionsPerGuest ?? ""} onChange={(e) => update({ maxCompanionsPerGuest: e.target.value === "" ? null : Number(e.target.value) })} />
              </Field>}
              <Field htmlFor="studio-deadline" label="Prazo para confirmar presença">
                <Input id="studio-deadline" type="datetime-local" value={draft.rsvpDeadline} onChange={(e) => update({ rsvpDeadline: e.target.value })} />
              </Field>
            </>}
            {step === 5 && <>
              <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Última revisão</p>
              <h2 className="font-heading text-2xl font-semibold">Tudo pronto para começar?</h2>
              <div className="rounded-[1.25rem] bg-app-surface-muted p-4">
                <p className="break-words font-heading text-lg font-semibold">{draft.eventName || "Nome do evento"}</p>
                <p className="mt-1 text-sm text-app-ink-muted">{draft.dateOfEvent || "Data"} · {draft.timeOfEvent || "Horário"} · {draft.city || "Cidade"} · {draft.state || "Estado"}</p>
              </div>
              <p className="text-sm leading-6 text-app-ink-muted">O convite será salvo como rascunho. Você poderá publicar na página do evento após revisar o plano e concluir o pagamento necessário.</p>
            </>}
            {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-2 border-t border-app-line bg-app-surface py-3 sm:static sm:pt-4">
              {step > 0 ? <Button type="button" variant="outline" onClick={() => { setError(""); setStep(step - 1); }}><ArrowLeft aria-hidden="true" /> Voltar</Button> : <span />}
              <Button type="submit" className="min-h-11">{saving ? "Salvando…" : step === 5 ? "Salvar rascunho" : "Continuar"}{step < 5 && <ArrowRight aria-hidden="true" />}</Button>
            </div>
            {localSaved && <p className="text-xs text-app-ink-muted">Rascunho salvo neste navegador</p>}
          </fieldset>
        </form>
        {!mobilePreview && <aside className={preview || step === 0 ? "hidden min-w-0 space-y-3 sm:block" : "hidden min-w-0 space-y-3 lg:block"}>
          <div className="flex items-baseline justify-between gap-2"><h2 className="font-heading text-xl font-semibold">Prévia</h2>
            {step < 5 && <span className="text-xs text-app-ink-muted">Campos em branco usam exemplos</span>}
          </div>
          {preview && <div role="group" aria-label="Largura da prévia" className="hidden flex-wrap gap-2 sm:flex">
            {previewSizes.map(({ label, width }) => <Button key={width} type="button" size="sm"
              variant={previewWidth === width ? "secondary" : "outline"} aria-pressed={previewWidth === width}
              onClick={() => setPreviewWidth(width)}>{label} · {width} px</Button>)}
          </div>}
          <div className="mx-auto w-full min-w-0" style={preview ? { maxWidth: previewWidth } : undefined}>
            <InvitationView previewEvent={previewEvent} />
          </div>
        </aside>}
      </div>
    </section>
  );
}
